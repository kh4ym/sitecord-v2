import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common'
import type { HouseSummary, User } from '@sitecord/shared'
import { CurrentUser } from '../auth/signed-in.ts'
import { IdPipe } from '../common/ids.ts'
import { Allow, CurrentHouse } from '../houses/house.guard.ts'
import { CheckTaskDto, CreateTaskDto, CreateUpdateDto, EditUpdateDto, TickTaskDto } from './work.dto.ts'
import { WorkService } from './work.service.ts'

@Controller('houses/:houseId')
export class WorkController {
  constructor(private readonly work: WorkService) {}

  @Allow('viewHouse')
  @Get('work')
  list(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary) {
    return this.work.list(user.id, house)
  }

  @Allow('doWork')
  @Post('updates')
  async addUpdate(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Body() input: CreateUpdateDto) {
    await this.work.addUpdate(user, house.id, input)
    return { id: input.id }
  }

  @Allow('doWork')
  @Patch('updates/:updateId')
  @HttpCode(204)
  async editUpdate(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Param('updateId', IdPipe) id: string, @Body() change: EditUpdateDto) {
    await this.work.editUpdate(user, house.id, id, change)
  }

  @Allow('doWork')
  @Delete('updates/:updateId')
  @HttpCode(204)
  async removeUpdate(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Param('updateId', IdPipe) id: string) {
    await this.work.removeUpdate(user, house.id, id)
  }

  @Allow('doWork')
  @Patch('tasks/:taskId')
  @HttpCode(204)
  async tick(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Param('taskId', IdPipe) id: string, @Body() { done }: TickTaskDto) {
    await this.work.tick(user, house.id, id, done)
  }

  @Allow('check')
  @Post('tasks/:taskId/check')
  @HttpCode(204)
  async check(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Param('taskId', IdPipe) id: string, @Body() input: CheckTaskDto) {
    await this.work.check(user, house.id, id, input)
  }

  @Allow('manageHouse')
  @Post('tasks')
  async addTask(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Body() input: CreateTaskDto) {
    await this.work.addTask(user, house.id, input)
    return { id: input.id }
  }

  @Allow('manageHouse')
  @Delete('tasks/:taskId')
  @HttpCode(204)
  async removeTask(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Param('taskId', IdPipe) id: string) {
    await this.work.removeTask(user, house.id, id)
  }
}
