import { WORKS, type Skill } from '@sitecord/shared'
import { Check, Exactly, Id, Ids, Instant, OneOf, OrNull, Whole, Words, YesNo } from '../common/rules.ts'

export class CreateUpdateDto {
  @Id()
  id!: string

  @Check((u: CreateUpdateDto) => !!(u.body || u.photoIds?.length || u.taskIds?.length), 'Add a photo, a note or a finished step')
  @Words({ max: 2000 })
  body: string = ''

  @OrNull()
  @Whole({ min: 0, max: 500 })
  workers: number | null = null

  @Ids(6, 'Add up to 6 photos')
  photoIds: string[] = []

  /** Steps finished with this update. */
  @Ids(60)
  taskIds: string[] = []

  /** When it was written on the phone. */
  @OrNull()
  @Instant()
  writtenAt: string | null = null

  /** The work it is about. */
  @OrNull()
  @OneOf(WORKS)
  trade: Skill | null = null
}

/** Correcting an update: its words, not its photos or steps. */
export class EditUpdateDto {
  @Words({ max: 2000 })
  body!: string

  @OrNull()
  @Whole({ min: 0, max: 500 })
  workers!: number | null
}

export class CreateTaskDto {
  @Id()
  id!: string

  @Exactly({ min: 0, max: 20 })
  stage!: string

  @Words({ min: 2, max: 80, short: 'Name the step' })
  title!: string

  @OneOf(WORKS)
  trade: Skill = 'GREY'
}

export class TickTaskDto {
  @YesNo()
  done!: boolean
}

export class CheckTaskDto {
  @YesNo()
  passed!: boolean

  @Check((c: CheckTaskDto) => c.passed || !!c.note, 'Say what needs fixing')
  @Words({ max: 1000 })
  note: string = ''
}
