import { Body, Controller, Get, HttpCode, Param, Patch, Post, Req, Res, UseGuards } from '@nestjs/common'
import type { User } from '@sitecord/shared'
import type { Request, Response } from 'express'
import { RateLimit } from '../common/rate-limit.guard.ts'
import { config } from '../config.ts'
import { DEMO_PEOPLE } from '../demo.ts'
import { LiveService } from '../live/live.service.ts'
import { ChangePasswordDto, LanguageDto, LoginDto, RegisterDto } from './auth.dto.ts'
import { AuthService } from './auth.service.ts'
import { SessionsService } from './sessions.service.ts'
import { CurrentUser, Public } from './signed-in.ts'

const attempts = new RateLimit(30, 15 * 60_000)
// Guessing one person's password from many addresses is slowed down too.
const perAccount = new RateLimit(20, 15 * 60_000, (req) => String(req.body?.email ?? '').trim().toLowerCase().slice(0, 200))

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    private readonly live: LiveService,
  ) {}

  @Public()
  @UseGuards(attempts)
  @Post('register')
  register(@Body() input: RegisterDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.register(input, req, res)
  }

  @Public()
  @UseGuards(attempts, perAccount)
  @Post('login')
  @HttpCode(200)
  login(@Body() input: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.login(input, req, res)
  }

  @Public()
  @Get('demo')
  demoPeople() {
    return config.demo ? DEMO_PEOPLE.map(({ key, name, blurb }) => ({ key, name, blurb })) : []
  }

  @Public()
  @UseGuards(attempts)
  @Post('demo/:key')
  @HttpCode(200)
  demo(@Param('key') key: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.demo(key, req, res)
  }

  /** Who is signed in, or null. */
  @Public()
  @Get('me')
  me(@Req() req: Request, @Res() res: Response) {
    res.json(req.user ?? null)
  }

  @Patch('me')
  @HttpCode(204)
  async setLanguage(@CurrentUser() user: User, @Body() { language }: LanguageDto) {
    await this.auth.setLanguage(user.id, language)
  }

  @UseGuards(attempts)
  @Post('password')
  @HttpCode(204)
  async changePassword(@CurrentUser() user: User, @Req() req: Request, @Body() input: ChangePasswordDto) {
    for (const session of await this.auth.changePassword(user.id, req.sessionHash!, input)) this.live.disconnect(session)
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.sessions.end(req, res)
    this.live.disconnect(req.sessionHash!)
  }
}
