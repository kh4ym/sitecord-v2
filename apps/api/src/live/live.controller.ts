import { Controller, Get, Req, Res } from '@nestjs/common'
import type { User } from '@sitecord/shared'
import type { Request, Response } from 'express'
import { CurrentUser } from '../auth/signed-in.ts'
import { LiveService } from './live.service.ts'

@Controller('stream')
export class LiveController {
  constructor(private readonly live: LiveService) {}

  /** Stays open, and carries every change to this person's screen as it happens. */
  @Get()
  open(@CurrentUser() user: User, @Req() req: Request, @Res() res: Response) {
    this.live.subscribe(user.id, req.sessionHash!, res)
  }
}
