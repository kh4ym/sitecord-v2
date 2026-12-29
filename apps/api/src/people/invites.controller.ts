import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common'
import type { User } from '@sitecord/shared'
import { CurrentUser, Public } from '../auth/signed-in.ts'
import { RateLimit } from '../common/rate-limit.guard.ts'
import { PeopleService } from './people.service.ts'

@UseGuards(new RateLimit(60, 15 * 60_000))
@Controller('invites')
export class InvitesController {
  constructor(private readonly people: PeopleService) {}

  @Public()
  @Get(':token')
  read(@Param('token') token: string) {
    return this.people.readInvite(token)
  }

  @Post(':token/join')
  async join(@CurrentUser() user: User, @Param('token') token: string) {
    await this.people.askToJoin(user, token)
    return { ok: true }
  }
}
