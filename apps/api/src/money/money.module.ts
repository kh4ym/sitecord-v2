import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { HousesModule } from '../houses/houses.module.ts'
import { PhotosModule } from '../photos/photos.module.ts'
import { HouseRequest } from '../requests/house-request.entity.ts'
import { Cost } from './cost.entity.ts'
import { MoneyController } from './money.controller.ts'
import { MoneyService } from './money.service.ts'

@Module({ imports: [TypeOrmModule.forFeature([Cost, HouseRequest]), HousesModule, PhotosModule], controllers: [MoneyController], providers: [MoneyService] })
export class MoneyModule {}
