import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common'
import type { Request, Response } from 'express'
import { HttpError, notFound } from '../lib/errors.ts'

/** Every failed request answers in one shape: a code, a sentence for the person, and the fields to fix. */
export function answerFor(err: any, where: string) {
  if (err instanceof HttpException && err.getStatus() === 404) err = notFound()
  if (err instanceof HttpError) return { status: err.status, body: { code: err.code, message: err.message, fields: err.fields } }
  const given = err instanceof HttpException ? err.getStatus() : err?.status
  const status = typeof given === 'number' && given < 500 ? given : 500
  if (status === 500) console.error(where, err)
  return { status, body: { code: status === 500 ? 'INTERNAL' : 'BAD_REQUEST', message: status === 500 ? 'Something went wrong on our side. Try again.' : 'That request could not be read' } }
}

@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  catch(err: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp()
    const req = http.getRequest<Request>()
    const res = http.getResponse<Response>()
    if (res.headersSent) return void res.end()
    const { status, body } = answerFor(err, `${req.method} ${req.path}`)
    res.status(status).json(body)
  }
}
