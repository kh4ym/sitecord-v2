import { INVITED_ROLES, MAX_BUDGET, ROLES, STAY_AS, TRADES, WORKS, englishCity, type Role, type StayAs, type Trade, type Skill } from '@sitecord/shared'
import { OneOf, Optional, OrNull, Some, Whole, Words, YesNo } from '../common/rules.ts'

export class InviteDto {
  @OneOf(['OWNER', ...INVITED_ROLES])
  role!: Role

  /** For a contractor: their trade, and for an overall contractor the work they are given. */
  @OrNull()
  @OneOf(TRADES)
  trade: Trade | null = null

  @OrNull()
  @Some(WORKS, 'Choose at least one kind of work')
  scopes: Skill[] | null = null
}

/** What a contractor already on the house does. */
export class DoingDto {
  @OneOf(TRADES)
  trade!: Trade

  @OrNull()
  @Some(WORKS, 'Choose at least one kind of work')
  scopes: Skill[] | null = null
}

export class AnswerJoinDto {
  @YesNo()
  accept!: boolean

  /** The role on the screen, so a request that has just changed can't be accepted by mistake. */
  @Optional()
  @OneOf(ROLES)
  role?: Role

  @Optional()
  @OrNull()
  @OneOf(TRADES)
  trade?: Trade | null

  @Optional()
  @OrNull()
  @Some(WORKS, 'Choose at least one kind of work')
  scopes?: Skill[] | null

  /** What the person handing over a house becomes. */
  @OneOf(STAY_AS)
  stayAs: StayAs = 'CONTRACTOR'
}

export class InspectorProfileDto {
  @Words({ min: 2, max: 60, short: 'Enter your city', tidy: englishCity })
  city!: string

  @Whole({ min: 0, max: 70 })
  years!: number

  @Whole({ min: 100, max: MAX_BUDGET, low: 'Enter an amount', high: 'That amount is too large' })
  feePaisa!: number

  @Words({ min: 3, max: 40, short: 'Enter your PEC number' })
  licence!: string

  @Words({ max: 600 })
  about: string = ''

  @YesNo()
  listed!: boolean
}

export class AskInspectorDto {
  @Words({ max: 500 })
  note: string = ''
}
