import { Matches, MaxLength } from 'class-validator'
import { Check, Part } from '../common/rules.ts'
import { isPushService } from './push-services.ts'

const BASE64 = /^[\w-]{10,200}={0,2}$/

export class PushKeysDto {
  @Matches(BASE64)
  p256dh!: string

  @Matches(BASE64)
  auth!: string
}

export class AddDeviceDto {
  @Check((_, v) => typeof v === 'string' && isPushService(v), 'This browser’s alerts are not supported')
  @MaxLength(1000)
  endpoint!: string

  @Part(() => PushKeysDto)
  keys!: PushKeysDto
}
