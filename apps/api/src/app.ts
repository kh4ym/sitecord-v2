import { existsSync } from 'node:fs'
import path from 'node:path'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import express, { type RequestHandler } from 'express'
import { AppModule } from './app.module.ts'
import { config } from './config.ts'
import { forbidden } from './lib/errors.ts'

const CSP = [
  "default-src 'self'",
  "img-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join('; ')

const safeHeaders: RequestHandler = (_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=(), payment=(), usb=()')
  if (config.production) res.setHeader('Content-Security-Policy', CSP)
  next()
}

/** Private by default: nothing from the API is kept by browsers or proxies. Photos opt out, for this browser only. */
const keepNothing: RequestHandler = (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store')
  next()
}

/** Refuses changes sent from another website using the visitor's cookie. */
const sameSiteOnly: RequestHandler = (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  const { origin } = req.headers
  if (!origin) return next()
  const host = URL.canParse(origin) ? new URL(origin).host : null
  if (origin === config.origin || host === req.headers.host) return next()
  throw forbidden('This request came from another site')
}

export async function createApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false, logger: ['error', 'warn'], abortOnError: false })
  app.disable('x-powered-by')
  app.set('trust proxy', config.production ? 1 : false) // Caddy sits in front
  app.use(safeHeaders)
  app.use('/api', keepNothing, express.json({ limit: '200kb' }), sameSiteOnly)

  if (existsSync(config.webDir)) {
    app.use('/assets', express.static(path.join(config.webDir, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }))
    app.use(express.static(config.webDir))
    // Every other address outside the API is a page of the web app.
    app.getHttpAdapter().getInstance().get(/^\/(?!api(\/|$))/, (_req: unknown, res: express.Response) => res.sendFile('index.html', { root: config.webDir }))
  }
  app.setGlobalPrefix('api')
  return app
}
