import { Module } from '@nestjs/common'
import { HousesModule } from '../houses/houses.module.ts'
import { PhotosModule } from '../photos/photos.module.ts'
import { WorkController } from './work.controller.ts'
import { WorkService } from './work.service.ts'

@Module({ imports: [HousesModule, PhotosModule], controllers: [WorkController], providers: [WorkService] })
export class WorkModule {}
