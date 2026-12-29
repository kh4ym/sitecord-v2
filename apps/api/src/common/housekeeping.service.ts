import { Injectable, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common'
import { AuthService } from '../auth/auth.service.ts'
import { SessionsService } from '../auth/sessions.service.ts'
import { PeopleService } from '../people/people.service.ts'
import { PhotosService } from '../photos/photos.service.ts'

/** Every hour: clears ended sessions, used-up codes and links, old invites, and photos that were uploaded but never posted. */
@Injectable()
export class Housekeeping implements OnApplicationBootstrap, OnModuleDestroy {
  private timer: NodeJS.Timeout | undefined
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    private readonly people: PeopleService,
    private readonly photos: PhotosService,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => this.tidy().catch((e) => console.error('tidying:', e.message)), 3_600_000)
    this.timer.unref()
  }
  onModuleDestroy() {
    clearInterval(this.timer)
  }

  async tidy(): Promise<void> {
    await this.sessions.clearEnded()
    await this.auth.clearOld()
    await this.people.clearExpiredInvites()
    await this.photos.clearLoose()
  }
}
