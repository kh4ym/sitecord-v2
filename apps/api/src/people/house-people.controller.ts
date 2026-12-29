import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common'
import type { HouseSummary, User } from '@sitecord/shared'
import { CurrentUser } from '../auth/signed-in.ts'
import { IdPipe } from '../common/ids.ts'
import { Allow, CurrentHouse } from '../houses/house.guard.ts'
import { InspectorsService } from './inspectors.service.ts'
import { AskInspectorDto, InviteDto } from './people.dto.ts'
import { PeopleService } from './people.service.ts'

/** The people of one house. */
@Controller('houses/:houseId')
export class HousePeopleController {
  constructor(
    private readonly people: PeopleService,
    private readonly inspectors: InspectorsService,
  ) {}

  @Allow('managePeople')
  @Post('invites')
  @HttpCode(200)
  async invite(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Body() { role }: InviteDto) {
    return { token: await this.people.invite(user, house.id, role) }
  }

  @Allow('managePeople')
  @Get('joins')
  joins(@CurrentHouse() house: HouseSummary) {
    return this.people.waiting({ houseId: house.id })
  }

  /** Anyone can leave; only the owner can remove someone else. */
  @Allow('viewHouse')
  @Delete('members/:userId')
  @HttpCode(204)
  async remove(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Param('userId', IdPipe) target: string) {
    await this.people.remove(user, house.id, target)
  }

  @Allow('managePeople')
  @Post('inspectors/:userId')
  async askInspector(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Param('userId', IdPipe) target: string, @Body() { note }: AskInspectorDto) {
    await this.inspectors.ask(user, house.id, target, note)
    return { ok: true }
  }
}
