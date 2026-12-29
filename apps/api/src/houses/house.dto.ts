import { MAX_BUDGET, MAX_FLOORS, MIN_BUDGET, PLOT_LIMITS, englishCity, plotProblem } from '@sitecord/shared'
import { Between, Check, Id, Optional, OrNull, Part, Whole, Words, YesNo } from '../common/rules.ts'

const Name = (min = 0) => Words({ min, max: 80, short: 'Give the house a name', long: 'Use 80 characters or fewer' })
const Area = () => Words({ max: 120, long: 'Use 120 characters or fewer' })
const City = () => Words({ min: 2, max: 60, short: 'Enter the city', tidy: englishCity })
const Width = () => Whole({ min: PLOT_LIMITS.width[0], max: PLOT_LIMITS.width[1] })
const Depth = () => Whole({ min: PLOT_LIMITS.depth[0], max: PLOT_LIMITS.depth[1] })
const Floors = () => Whole({ min: 1, max: MAX_FLOORS })

export class CreateHouseDto {
  /** Chosen by the app, so sending the same form twice can't create two houses. */
  @Id()
  id!: string

  @Name()
  name: string = ''

  @Area()
  area: string = ''

  @City()
  city!: string

  @Width()
  widthFt!: number

  @Check((h: CreateHouseDto) => !(h.widthFt > 0 && h.depthFt > 0) || !plotProblem(h.widthFt, h.depthFt), 'That shape is too long or too wide for a house')
  @Depth()
  depthFt!: number

  @Floors()
  floors!: number

  /** Set up by a contractor, to be handed to its owner. */
  @YesNo()
  forClient: boolean = false
}

export class SiteDto {
  @Between(-90, 90)
  lat!: number

  @Between(-180, 180)
  lng!: number
}

/** Any mix of these can be sent; what is left out stays as it is. */
export class UpdateHouseDto {
  static readonly strict = true

  @Optional()
  @Name(1)
  name?: string

  @Optional()
  @Area()
  area?: string

  @Optional()
  @City()
  city?: string

  @Optional()
  @Width()
  widthFt?: number

  @Optional()
  @Depth()
  depthFt?: number

  @Optional()
  @Floors()
  floors?: number

  @Optional()
  @Whole({ min: MIN_BUDGET, max: MAX_BUDGET, low: 'Enter at least Rs 1 lakh', high: 'That is more than SiteCord can track' })
  budgetPaisa?: number

  @Optional()
  @OrNull()
  @Part(() => SiteDto)
  site?: SiteDto | null

  /** How far the build had got before SiteCord. Steps people ticked themselves are never undone by it. */
  @Optional()
  @Whole({ min: 0, max: MAX_FLOORS + 3 })
  startStage?: number

  @Optional()
  @YesNo()
  setupHidden?: boolean

  @Optional()
  @YesNo()
  skipInspector?: boolean

  @Optional()
  @YesNo()
  selfRun?: boolean
}
