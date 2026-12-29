import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common'
import type { User } from '@sitecord/shared'
import { CurrentUser } from '../auth/signed-in.ts'
import { IdPipe } from '../common/ids.ts'
import { AnswerJoinDto } from './people.dto.ts'
import { PeopleService } from './people.service.ts'

/** What is waiting for this person, or that they are waiting for. */
@Controller('joins')
export class JoinsController {
  constructor(private readonly people: PeopleService) {}

  @Get()
  mine(@CurrentUser() user: User) {
    return this.people.waiting({ userId: user.id })
  }

  @Post(':joinId/answer')
  @HttpCode(204)
  async answer(@CurrentUser() user: User, @Param('joinId', IdPipe) id: string, @Body() input: AnswerJoinDto) {
    await this.people.answer(user, id, input)
  }
}
