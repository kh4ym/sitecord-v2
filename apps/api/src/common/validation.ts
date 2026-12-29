import { Injectable, ValidationPipe, type ArgumentMetadata, type ValidationError } from '@nestjs/common'
import { HttpError } from '../lib/errors.ts'

/** The first problem with each field, named the way the web app expects: "keys.auth", "site.lat". */
function fieldsIn(errors: ValidationError[], parent = '', found: Record<string, string> = {}): Record<string, string> {
  for (const e of errors) {
    const name = parent + e.property
    const problems = Object.values(e.constraints ?? {})
    if (problems.length) found[name] ??= problems[0]!
    fieldsIn(e.children ?? [], `${name}.`, found)
  }
  return found
}
export const invalid = (fields: Record<string, string>, message = 'Check the highlighted fields') => new HttpError(400, 'VALIDATION', message, fields)
const exceptionFactory = (errors: ValidationError[]) => invalid(fieldsIn(errors))

/** Checks every request body against its DTO. What a DTO doesn't name is dropped, or refused if the DTO is marked strict. */
@Injectable()
export class DtoPipe extends ValidationPipe {
  constructor() {
    super({ transform: true, whitelist: true, exceptionFactory })
  }
  override async transform(value: any, meta: ArgumentMetadata) {
    const checked = await super.transform(value, meta)
    if ((meta.metatype as { strict?: boolean } | undefined)?.strict) {
      const unknown = Object.keys(value ?? {}).filter((key) => !Object.hasOwn(checked, key))
      if (unknown.length) throw invalid({ '': 'Nothing to change' })
    }
    return checked
  }
}
