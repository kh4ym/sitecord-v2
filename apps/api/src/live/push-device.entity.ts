import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from 'typeorm'
import { Session } from '../auth/session.entity.ts'
import { CreatedAt } from '../db/columns.ts'

/** A device that asked for alerts. Tied to the session, so signing out stops them. */
@Entity('push_devices')
export class PushDevice {
  @PrimaryColumn('text')
  endpoint!: string

  @Column('text', { name: 'session_hash' })
  sessionHash!: string

  @ManyToOne(() => Session, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_hash' })
  session!: Relation<Session>

  @Column('text')
  p256dh!: string

  @Column('text')
  auth!: string

  @CreatedAt()
  createdAt!: Date
}
