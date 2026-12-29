import { Injectable, type PipeTransform } from '@nestjs/common'
import { isUUID } from 'class-validator'
import { notFound } from '../lib/errors.ts'

/** An id from the address, or "not found" when it isn't one. */
@Injectable()
export class IdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isUUID(value, 'all')) throw notFound()
    return value
  }
}
