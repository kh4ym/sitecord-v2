import { Injectable } from '@nestjs/common'
import type { EntityManager } from 'typeorm'
import { sqlIn } from '../db/data-source.ts'
import { happened, type Happened } from '../services/house.ts'

@Injectable()
export class HistoryService {
  /** Everything that follows a change: history, live refresh and alerts. Always inside the change's own transaction. */
  async record(tx: EntityManager, event: Happened): Promise<void> {
    await happened(sqlIn(tx), event)
  }
}
