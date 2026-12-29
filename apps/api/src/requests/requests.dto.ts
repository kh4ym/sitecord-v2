import { MAX_BUDGET, REQUEST_KINDS, type RequestKind } from '@sitecord/shared'
import { Id, Ids, OneOf, Optional, OrNull, Whole, Words, YesNo } from '../common/rules.ts'

export class CreateRequestDto {
  @Id()
  id!: string

  @OneOf(Object.keys(REQUEST_KINDS))
  kind!: RequestKind

  @Words({ min: 3, max: 120, short: 'Write a short title' })
  title!: string

  @Words({ max: 2000 })
  body: string = ''

  @OrNull()
  @Whole({ min: 100, max: MAX_BUDGET, low: 'Enter an amount', high: 'That amount is too large' })
  amountPaisa: number | null = null

  @Ids(6, 'Add up to 6 photos')
  photoIds: string[] = []
}

export class ReplyDto {
  @Id()
  id!: string

  @Words({ min: 1, max: 2000, short: 'Write a reply' })
  body!: string
}

export class CloseRequestDto {
  @Optional()
  @YesNo()
  approve?: boolean
}
