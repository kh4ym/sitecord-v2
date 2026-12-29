import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common'
import type { CodeSent, SignInOptions, User } from '@sitecord/shared'
import type { Request, Response } from 'express'
import { RateLimit } from '../common/rate-limit.guard.ts'
import { config } from '../config.ts'
import { DEMO_PEOPLE } from '../demo.ts'
import { LiveService } from '../live/live.service.ts'
import { HttpError, notFound } from '../lib/errors.ts'
import { ChangePasswordDto, CodeAgainDto, CodeDto, ForgotDto, LanguageDto, LoginDto, RegisterDto, ResetDto } from './auth.dto.ts'
import { AuthService } from './auth.service.ts'
import { GoogleService, originOf } from './google.service.ts'
import { SessionsService } from './sessions.service.ts'
import { CurrentUser, Public } from './signed-in.ts'

const attempts = new RateLimit(30, 15 * 60_000)
// Counted apart from passwords, because many phones share one address. Each code also has its own, much smaller limit.
const codeAttempts = new RateLimit(60, 15 * 60_000)
const googleAttempts = new RateLimit(60, 15 * 60_000)
// Guessing one person's password from many addresses is slowed down too.
const perAccount = new RateLimit(20, 15 * 60_000, (req) => String(req.body?.email ?? '').trim().toLowerCase().slice(0, 200))

// Few enough that nobody's inbox can be flooded.
const resetsPerAccount = new RateLimit(5, 60 * 60_000, (req) => String(req.body?.email ?? '').trim().toLowerCase().slice(0, 200))

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    private readonly live: LiveService,
    private readonly google: GoogleService,
  ) {}

  @Public()
  @UseGuards(attempts)
  @Post('register')
  register(@Body() input: RegisterDto, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<User | CodeSent> {
    return this.auth.register(input, req, res)
  }

  @Public()
  @UseGuards(attempts, perAccount)
  @Post('login')
  @HttpCode(200)
  login(@Body() input: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<User | CodeSent> {
    return this.auth.login(input, req, res)
  }

  /** The second step: the code that was sent by email. */
  @Public()
  @UseGuards(codeAttempts)
  @Post('code')
  @HttpCode(200)
  code(@Body() input: CodeDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.finishWithCode(input, req, res)
  }

  @Public()
  @UseGuards(codeAttempts)
  @Post('code/again')
  @HttpCode(204)
  async codeAgain(@Body() { token }: CodeAgainDto) {
    await this.auth.sendCodeAgain(token)
  }

  /** Answers the same whether or not the email has an account. */
  @Public()
  @UseGuards(codeAttempts, resetsPerAccount)
  @Post('forgot')
  @HttpCode(204)
  async forgot(@Body() { email }: ForgotDto, @Req() req: Request) {
    await this.auth.forgot(email, originOf(req))
  }

  @Public()
  @UseGuards(codeAttempts)
  @Post('reset')
  @HttpCode(200)
  async reset(@Body() input: ResetDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { user, ended } = await this.auth.reset(input, req, res)
    for (const session of ended) this.live.disconnect(session)
    return user
  }

  /** Which ways of signing in this server offers. */
  @Public()
  @Get('options')
  options(): SignInOptions {
    return this.auth.options()
  }

  @Public()
  @UseGuards(googleAttempts)
  @Get('google')
  googleStart(@Query('to') to: string, @Req() req: Request, @Res() res: Response) {
    if (!config.google) throw notFound()
    res.redirect(this.google.start(req, res, to))
  }

  /** Google sends people back here. It is a page rather than an API call, so problems go to the sign-in page. */
  @Public()
  @UseGuards(googleAttempts)
  @Get('google/callback')
  async googleBack(@Req() req: Request, @Res() res: Response) {
    if (!config.google) throw notFound()
    try {
      const { person, to } = await this.google.finish(req, res)
      for (const session of await this.auth.withGoogle(person, req, res)) this.live.disconnect(session)
      res.redirect(to)
    } catch (e) {
      if (!(e instanceof HttpError)) console.error('google sign-in:', (e as Error).message)
      res.redirect(`/signin?google=${req.query.error === 'access_denied' ? 'cancelled' : e instanceof HttpError && e.code === 'GOOGLE_UNVERIFIED' ? 'unverified' : 'failed'}`)
    }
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
