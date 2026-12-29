import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common'
import type { HouseSummary, User } from '@sitecord/shared'
import { CurrentUser } from '../auth/signed-in.ts'
import { IdPipe } from '../common/ids.ts'
import { Allow, CurrentHouse } from '../houses/house.guard.ts'
import { CloseRequestDto, CreateRequestDto, ReplyDto } from './requests.dto.ts'
import { RequestsService } from './requests.service.ts'

@Controller('houses/:houseId/requests')
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  @Allow('ask')
  @Get()
  list(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary) {
    return this.requests.list(user.id, house)
  }

  @Allow('ask')
  @Get(':requestId')
  one(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Param('requestId', IdPipe) id: string) {
    return this.requests.one(user.id, house, id)
  }

  @Allow('ask')
  @Post()
  async add(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Body() input: CreateRequestDto) {
    await this.requests.add(user, house.id, input)
    return { id: input.id }
  }

  @Allow('ask')
  @Post(':requestId/messages')
  async reply(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Param('requestId', IdPipe) id: string, @Body() input: ReplyDto) {
    await this.requests.reply(user, house.id, id, input)
    return { id: input.id }
  }

  @Allow('ask')
  @Post(':requestId/close')
  @HttpCode(204)
  async close(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Param('requestId', IdPipe) id: string, @Body() input: CloseRequestDto) {
    await this.requests.close(user, house.id, id, input)
  }
}
