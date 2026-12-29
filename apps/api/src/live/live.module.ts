import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { LiveController } from './live.controller.ts'
import { LiveService } from './live.service.ts'
import { PushDevice } from './push-device.entity.ts'
import { PushController } from './push.controller.ts'
import { PushService } from './push.service.ts'
import { Setting } from './setting.entity.ts'

@Module({
  imports: [TypeOrmModule.forFeature([PushDevice, Setting])],
  controllers: [LiveController, PushController],
  providers: [LiveService, PushService],
  exports: [LiveService],
})
export class LiveModule {}
