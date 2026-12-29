import { IsUUID, ValidateIf } from 'class-validator'

export class MarkReadDto {
  /** Which one to mark. Left out, all of them are. */
  @ValidateIf((d: MarkReadDto) => d.id !== undefined)
  @IsUUID('all', { message: 'Not found' })
  id?: string
}
