import { Controller, Get, Param, Post, Req, Res, UseGuards, UseInterceptors } from '@nestjs/common'
import type { HouseSummary, User } from '@sitecord/shared'
import type { Request, Response } from 'express'
import { CurrentUser } from '../auth/signed-in.ts'
import { IdPipe } from '../common/ids.ts'
import { RateLimit } from '../common/rate-limit.guard.ts'
import { Allow, CurrentHouse } from '../houses/house.guard.ts'
import { PhotoBody } from './photo-body.interceptor.ts'
import { PhotosService } from './photos.service.ts'

@Controller('houses/:houseId/photos')
export class PhotosController {
  constructor(private readonly photos: PhotosService) {}

  @Allow('ask')
  @UseGuards(new RateLimit(200, 60 * 60_000))
  @UseInterceptors(PhotoBody)
  @Post()
  async add(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Req() req: Request) {
    return { id: await this.photos.add(user.id, house.id, req.body) }
  }

  @Allow('viewHouse')
  @Get(':photoId')
  async read(@CurrentUser() user: User, @CurrentHouse() house: HouseSummary, @Param('photoId', IdPipe) id: string, @Res() res: Response) {
    const { mime, bytes } = await this.photos.read(user.id, house, id)
    res.setHeader('Content-Type', mime)
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable')
    res.end(bytes)
  }
}
