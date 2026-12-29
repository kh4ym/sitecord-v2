import { Body, Controller, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common'
import type { HouseSummary, User } from '@sitecord/shared'
import { CurrentUser } from '../auth/signed-in.ts'
import { IdPipe } from '../common/ids.ts'
import { RateLimit } from '../common/rate-limit.guard.ts'
import { HomeService } from './home.service.ts'
import { CreateHouseDto, UpdateHouseDto } from './house.dto.ts'
import { Allow, ChecksItself, CurrentHouse } from './house.guard.ts'
import { HousesService } from './houses.service.ts'

@Controller('houses')
export class HousesController {
  constructor(
    private readonly houses: HousesService,
    private readonly home: HomeService,
  ) {}

  @Get()
  list(@CurrentUser() user: User) {
    return this.houses.list(user.id)
  }

  @UseGuards(new RateLimit(40, 60 * 60_000))
  @Post()
  async create(@CurrentUser() user: User, @Body() input: CreateHouseDto) {
    await this.houses.create(user, input)
    return { id: input.id }
  }

  @Get('archived')
  archived(@CurrentUser() user: User) {
    return this.houses.archived(user.id)
  }

  @Allow('viewHouse')
  @Get(':houseId')
  one(@CurrentHouse() house: HouseSummary) {
    return this.houses.withMembers(house)
  }

  @Allow('viewHouse')
  @Get(':houseId/home')
  feed(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary) {
    return this.home.feed(user.id, house)
  }

  @Allow('manageHouse')
  @Patch(':houseId')
  update(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Body() change: UpdateHouseDto) {
    return this.houses.update(user, house.id, change)
  }

  @Allow('manageHouse')
  @Post(':houseId/archive')
  @HttpCode(204)
  async archive(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary) {
    await this.houses.archive(user, house.id)
  }

  /** An archived house is hidden from everyone, so this looks for its owner instead. */
  @ChecksItself()
  @Post(':houseId/restore')
  @HttpCode(204)
  async restore(@CurrentUser() user: User, @Param('houseId', IdPipe) houseId: string) {
    await this.houses.restore(user, houseId)
  }
}
