import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { LiveModule } from '../live/live.module.ts'
import { NotificationsModule } from '../notifications/notifications.module.ts'
import { User } from '../users/user.entity.ts'
import { AuthController } from './auth.controller.ts'
import { AuthService } from './auth.service.ts'
import { CodesService } from './codes.service.ts'
import { EmailCode } from './email-code.entity.ts'
import { GoogleService } from './google.service.ts'
import { MailService } from './mail.service.ts'
import { PasswordReset } from './password-reset.entity.ts'
import { Session } from './session.entity.ts'
import { SessionsService } from './sessions.service.ts'

@Module({
  imports: [TypeOrmModule.forFeature([User, Session, EmailCode, PasswordReset]), NotificationsModule, LiveModule],
  controllers: [AuthController],
  providers: [AuthService, SessionsService, CodesService, MailService, GoogleService],
  exports: [AuthService, SessionsService],
})
export class AuthModule {}
