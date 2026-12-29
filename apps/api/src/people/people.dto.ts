import { INVITED_ROLES, MAX_BUDGET, ROLES, STAY_AS, englishCity, type Role, type StayAs } from '@sitecord/shared'
import { OneOf, Optional, Whole, Words, YesNo } from '../common/rules.ts'

export class InviteDto {
  @OneOf(['OWNER', ...INVITED_ROLES])
  role!: Role
}

export class AnswerJoinDto {
  @YesNo()
  accept!: boolean

  /** The role on the screen, so a request that has just changed can't be accepted by mistake. */
  @Optional()
  @OneOf(ROLES)
  role?: Role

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
