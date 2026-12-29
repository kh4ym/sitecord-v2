import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common'
import type { HouseSummary, User } from '@sitecord/shared'
import { CurrentUser } from '../auth/signed-in.ts'
import { IdPipe } from '../common/ids.ts'
import { Allow, CurrentHouse } from '../houses/house.guard.ts'
import { CreateCostDto, DecideCostDto, EditCostDto } from './money.dto.ts'
import { MoneyService } from './money.service.ts'

@Controller('houses/:houseId')
export class MoneyController {
  constructor(private readonly money: MoneyService) {}

  @Allow('viewMoney')
  @Get('money')
  list(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary) {
    return this.money.list(user.id, house)
  }

  @Allow('addCost')
  @Post('costs')
  async add(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Body() input: CreateCostDto) {
    await this.money.add(user, house.id, input)
    return { id: input.id }
  }

  @Allow('addCost')
  @Patch('costs/:costId')
  @HttpCode(204)
  async edit(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Param('costId', IdPipe) id: string, @Body() change: EditCostDto) {
    await this.money.edit(user, house.id, id, change)
  }

  @Allow('addCost')
  @Delete('costs/:costId')
  @HttpCode(204)
  async remove(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Param('costId', IdPipe) id: string) {
    await this.money.remove(user, house.id, id)
  }

  @Allow('decide')
  @Post('costs/:costId/decide')
  @HttpCode(204)
  async decide(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Param('costId', IdPipe) id: string, @Body() answer: DecideCostDto) {
    await this.money.decide(user, house.id, id, answer)
  }
}
