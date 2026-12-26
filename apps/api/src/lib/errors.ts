export class HttpError extends Error {
  readonly status: number
  readonly code: string
  readonly fields?: Record<string, string>
  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message)
    this.status = status
    this.code = code
    this.fields = fields
  }
}
export const unauthorized = (m = 'Sign in to continue') => new HttpError(401, 'UNAUTHORIZED', m)
export const forbidden = (m = "Your role doesn't allow that") => new HttpError(403, 'FORBIDDEN', m)
export const notFound = (m = 'Not found') => new HttpError(404, 'NOT_FOUND', m)
export const conflict = (m: string, fields?: Record<string, string>) => new HttpError(409, 'CONFLICT', m, fields)
