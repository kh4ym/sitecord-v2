import type { Lang } from '@sitecord/shared'
import { Email, Exactly, OneOf, Words } from '../common/rules.ts'

export class RegisterDto {
  @Words({ min: 2, max: 80, short: 'Enter your name' })
  name!: string

  @Email()
  email!: string

  @Exactly({ min: 8, max: 200, short: 'Use at least 8 characters' })
  password!: string
}

export class LoginDto {
  @Email()
  email!: string

  @Exactly({ min: 1, max: 200, short: 'Enter your password' })
  password!: string
}

export class ChangePasswordDto {
  @Exactly({ min: 1, max: 200, short: 'Enter your password' })
  current!: string

  @Exactly({ min: 8, max: 200, short: 'Use at least 8 characters' })
  next!: string
}

export class LanguageDto {
  @OneOf(['en', 'ur'])
  language!: Lang
}
