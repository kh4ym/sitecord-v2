import { ValidationPipe, type ValidationError } from '@nestjs/common'
import { HttpError } from '../lib/errors.ts'

/** The first problem with each field, named the way the web app expects: "keys.auth", "photoIds.0". */
function fieldsIn(errors: ValidationError[], parent = '', found: Record<string, string> = {}): Record<string, string> {
  for (const e of errors) {
    const name = parent + e.property
    const [first] = Object.values(e.constraints ?? {})
    if (first) found[name] ??= first
    fieldsIn(e.children ?? [], `${name}.`, found)
  }
  return found
}

/** Checks every request body against its DTO. Anything the DTO doesn't name is dropped. */
export const validation = new ValidationPipe({
  transform: true,
  whitelist: true,
  exceptionFactory: (errors) => new HttpError(400, 'VALIDATION', 'Check the highlighted fields', fieldsIn(errors)),
})
