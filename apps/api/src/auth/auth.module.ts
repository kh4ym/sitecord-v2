import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { NotificationsModule } from '../notifications/notifications.module.ts'
import { User } from '../users/user.entity.ts'
import { AuthController } from './auth.controller.ts'
import { AuthService } from './auth.service.ts'
import { Session } from './session.entity.ts'
import { SessionsService } from './sessions.service.ts'

@Module({
  imports: [TypeOrmModule.forFeature([User, Session]), NotificationsModule],
  controllers: [AuthController],
  providers: [AuthService, SessionsService],
  exports: [SessionsService],
})
export class AuthModule {}
