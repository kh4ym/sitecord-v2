import { existsSync } from 'node:fs'
import path from 'node:path'
import { NestFactory } from '@nestjs/core'
import { ExpressAdapter, type NestExpressApplication } from '@nestjs/platform-express'
import express, { type ErrorRequestHandler } from 'express'
import { AppModule } from './app.module.ts'
import { loadUser } from './auth/sessions.ts'
import { config } from './config.ts'
import { db } from './db/index.ts'
import { answerFor } from './common/api-error.filter.ts'
import { checkOrigin } from './lib/http.ts'
import { authRoutes } from './routes/auth.ts'
import { houseRoutes } from './routes/houses.ts'
import { homeRoutes } from './routes/home.ts'
import { moneyRoutes } from './routes/money.ts'
import { pushRoutes } from './routes/push.ts'
import { housePeopleRoutes, peopleRoutes } from './routes/people.ts'
import { requestRoutes } from './routes/requests.ts'
import { workRoutes } from './routes/work.ts'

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

/** The routes still written for Express run first; whatever they don't know goes on to NestJS. */
export async function createApp(): Promise<NestExpressApplication> {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', config.production ? 1 : false) // Caddy sits in front

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=(), payment=(), usb=()')
    if (config.production) res.setHeader('Content-Security-Policy', CSP)
    next()
  })

  const api = express.Router()
  // Private by default: nothing from the API is kept by browsers or proxies. Photos opt out, for this browser only.
  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    next()
  })
  api.get('/health', async (_req, res) => {
    await db.q('SELECT 1').then(
      () => res.json({ ok: true }),
      () => res.status(503).json({ ok: false }),
    )
  })
  api.use(express.json({ limit: '200kb' }), checkOrigin, loadUser)
  api.use('/auth', authRoutes)
  api.use('/houses', houseRoutes)
  api.use('/houses/:houseId', homeRoutes, workRoutes, moneyRoutes, requestRoutes, housePeopleRoutes)
  api.use(pushRoutes, peopleRoutes)
  app.use('/api', api)

  if (existsSync(config.webDir)) {
    app.use('/assets', express.static(path.join(config.webDir, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }))
    app.use(express.static(config.webDir))
    app.get(/^\/(?!api(\/|$))/, (_req, res) => res.sendFile('index.html', { root: config.webDir }))
  }

  const onError: ErrorRequestHandler = (err, req, res, next) => {
    if (res.headersSent) return next(err)
    const { status, body } = answerFor(err, `${req.method} ${req.path}`)
    res.status(status).json(body)
  }
  app.use(onError)

  // The JSON above is already read, so NestJS must not read it again.
  const nest = await NestFactory.create<NestExpressApplication>(AppModule, new ExpressAdapter(app), { bodyParser: false, logger: ['error', 'warn'], abortOnError: false })
  nest.setGlobalPrefix('api')
  return nest
}
