import { Body, Controller, Delete, Get, HttpCode, Put, Req, UseGuards } from '@nestjs/common'
import type { Request } from 'express'
import { RateLimit } from '../common/rate-limit.guard.ts'
import { AddDeviceDto } from './push.dto.ts'
import { PushService } from './push.service.ts'

/** Alerts on this device while the app is closed, until it signs out. */
@Controller('push')
export class PushController {
  constructor(private readonly push: PushService) {}

  @Get()
  async key() {
    return { key: (await this.push.keys()).publicKey }
  }

  @UseGuards(new RateLimit(60, 60 * 60_000))
  @Put()
  @HttpCode(204)
  async add(@Req() req: Request, @Body() device: AddDeviceDto) {
    await this.push.add(req.sessionHash!, device)
  }

  @Delete()
  @HttpCode(204)
  async remove(@Req() req: Request) {
    await this.push.remove(req.sessionHash!)
  }
}
