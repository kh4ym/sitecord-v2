import { COST_CATEGORIES, MAX_BUDGET, type CostCategory } from '@sitecord/shared'
import { IsNumber } from 'class-validator'
import { Day, Id, Ids, OneOf, Optional, OrNull, Whole, Words, YesNo } from '../common/rules.ts'

export class EditCostDto {
  @Words({ min: 2, max: 120, short: 'Say what it was for' })
  what!: string

  @OneOf(Object.keys(COST_CATEGORIES))
  category!: CostCategory

  @Whole({ min: 100, max: MAX_BUDGET, low: 'Enter an amount', high: 'That amount is too large' })
  amountPaisa!: number

  @Day('Choose the date')
  spentOn!: string
}

export class CreateCostDto extends EditCostDto {
  @Id()
  id!: string

  @Ids(6, 'Add up to 6 photos')
  photoIds: string[] = []

  /** The agreed extra this pays for. */
  @OrNull()
  @Id()
  requestId: string | null = null
}

export class DecideCostDto {
  @YesNo()
  approve!: boolean

  /** The amount on the screen, so a cost that has just changed can't be approved by mistake. */
  @Optional()
  @IsNumber()
  amountPaisa?: number

  @Words({ max: 500, long: 'Use 500 characters or fewer' })
  note: string = ''
}
