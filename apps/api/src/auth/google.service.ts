import { createHash } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import type { Request, Response } from 'express'
import { config } from '../config.ts'
import { HttpError } from '../lib/errors.ts'
import { newToken } from './codes.service.ts'

export interface GooglePerson {
  sub: string
  email: string
  name: string
}

const COOKIE = config.production ? '__Host-google' : 'google'
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.production, path: '/' } as const
const failed = () => new HttpError(400, 'GOOGLE_FAILED', 'Google sign-in did not finish. Try again.')
export const originOf = (req: Request) => config.origin ?? `${req.protocol}://${req.headers.host}`
const callback = (req: Request) => `${originOf(req)}/api/auth/google/callback`

/** Only ever a page of this app, never another site. */
export function ownPage(to: unknown): string {
  if (typeof to !== 'string' || to.length > 300 || !to.startsWith('/')) return '/'
  const here = 'http://here.invalid'
  const url = URL.canParse(to, here) ? new URL(to, here) : null
  return url?.origin === here ? url.pathname + url.search : '/'
}

/** Signing in with Google: the authorization code flow with PKCE, state and nonce. */
@Injectable()
export class GoogleService {
  /** Where to send someone to choose their Google account. */
  start(req: Request, res: Response, to: string): string {
    const [state, nonce, verifier] = [newToken(), newToken(), newToken()]
    // Held by this browser alone, so a sign-in someone else started can't be finished here.
    res.cookie(COOKIE, [state, nonce, verifier, encodeURIComponent(ownPage(to))].join('.'), { ...cookieOptions, maxAge: 10 * 60_000 })
    return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
      client_id: config.google!.id,
      redirect_uri: callback(req),
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    })}`
  }

  async finish(req: Request, res: Response): Promise<{ person: GooglePerson; to: string }> {
    const cookie = (req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`))
    res.clearCookie(COOKIE, cookieOptions)
    const [state, nonce, verifier, to = ''] = decodeURIComponent(cookie?.slice(COOKIE.length + 1) ?? '').split('.')
    const { code } = req.query
    if (!state || req.query.state !== state || typeof code !== 'string') throw failed()
    const answer = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({ code, client_id: config.google!.id, client_secret: config.google!.secret, redirect_uri: callback(req), grant_type: 'authorization_code', code_verifier: verifier! }),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null)
    if (!answer?.ok) {
      console.error('google refused the sign-in:', answer?.status ?? 'no answer')
      throw failed()
    }
    return { person: this.read(((await answer.json()) as { id_token?: string }).id_token, nonce!), to: ownPage(decodeURIComponent(to)) }
  }

  /** The token came straight from Google over HTTPS, which vouches for it. What it says still has to be meant for us, now. */
  private read(token: string | undefined, nonce: string): GooglePerson {
    let c: Record<string, unknown>
    try {
      c = JSON.parse(Buffer.from(token!.split('.')[1]!, 'base64url').toString())
    } catch {
      throw failed()
    }
    const ours = ['https://accounts.google.com', 'accounts.google.com'].includes(c.iss as string) && c.aud === config.google!.id && c.nonce === nonce && Number(c.exp) * 1000 > Date.now()
    if (!ours || typeof c.sub !== 'string' || typeof c.email !== 'string') throw failed()
    if (c.email_verified !== true) throw new HttpError(403, 'GOOGLE_UNVERIFIED', 'Google has not confirmed that email yet')
    const email = c.email.trim().toLowerCase()
    return { sub: c.sub, email, name: String(c.name ?? '').trim().slice(0, 80) || email.split('@')[0]! }
  }
}
