import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { HousesModule } from '../houses/houses.module.ts'
import { PhotosModule } from '../photos/photos.module.ts'
import { HouseRequest } from './house-request.entity.ts'
import { RequestMessage } from './request-message.entity.ts'
import { RequestsController } from './requests.controller.ts'
import { RequestsService } from './requests.service.ts'

@Module({ imports: [TypeOrmModule.forFeature([HouseRequest, RequestMessage]), HousesModule, PhotosModule], controllers: [RequestsController], providers: [RequestsService] })
export class RequestsModule {}
