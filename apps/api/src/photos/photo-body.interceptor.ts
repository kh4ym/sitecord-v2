import { Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common'
import express, { type Request, type Response } from 'express'

const readBytes = express.raw({ type: () => true, limit: '1500kb' })

/** Reads the photo being sent. Interceptors run after guards, so who is asking is settled before anything is read. */
@Injectable()
export class PhotoBody implements NestInterceptor {
  async intercept(ctx: ExecutionContext, next: CallHandler) {
    const http = ctx.switchToHttp()
    await new Promise<void>((ok, fail) => readBytes(http.getRequest<Request>(), http.getResponse<Response>(), (err?: unknown) => (err ? fail(err) : ok())))
    return next.handle()
  }
}
