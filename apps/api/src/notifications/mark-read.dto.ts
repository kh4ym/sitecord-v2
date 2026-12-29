import { Id, Optional } from '../common/rules.ts'

export class MarkReadDto {
  /** Which one to mark. Left out, all of them are. */
  @Optional()
  @Id()
  id?: string
}
