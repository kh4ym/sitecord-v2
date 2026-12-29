import { Body, Controller, Get, Put, Res } from '@nestjs/common'
import type { User } from '@sitecord/shared'
import type { Response } from 'express'
import { CurrentUser } from '../auth/signed-in.ts'
import { InspectorsService } from './inspectors.service.ts'
import { InspectorProfileDto } from './people.dto.ts'

/** Someone's own listing as an inspector. */
@Controller('me/inspector')
export class MyListingController {
  constructor(private readonly inspectors: InspectorsService) {}

  /** The listing, or null when they haven't made one. */
  @Get()
  async read(@CurrentUser() user: User, @Res() res: Response) {
    res.json(await this.inspectors.profile(user.id))
  }

  @Put()
  save(@CurrentUser() user: User, @Body() profile: InspectorProfileDto) {
    return this.inspectors.save(user.id, profile)
  }
}
