import { Controller, Get, Res } from '@nestjs/common'
import { InjectDataSource } from '@nestjs/typeorm'
import type { Response } from 'express'
import { DataSource } from 'typeorm'
import { Public } from '../auth/signed-in.ts'

@Controller('health')
export class HealthController {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** Whether the app and its database are working. Docker asks this every few seconds. */
  @Public()
  @Get()
  async health(@Res({ passthrough: true }) res: Response) {
    const ok = await this.db.query('SELECT 1').then(() => true, () => false)
    if (!ok) res.status(503)
    return { ok }
  }
}
