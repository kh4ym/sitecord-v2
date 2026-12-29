import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from 'typeorm'
import { CreatedAt, Ref } from '../db/columns.ts'
import { User } from '../users/user.entity.ts'

/** Only a hash of the session token is kept, so a leaked database can't sign anyone in. */
@Entity('sessions')
export class Session {
  @PrimaryColumn('text', { name: 'token_hash' })
  tokenHash!: string

  @Ref('user_id')
  userId!: string

  @ManyToOne(() => User, (u) => u.sessions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: Relation<User>

  @Column('text', { name: 'user_agent', nullable: true })
  userAgent!: string | null

  @Column('timestamptz', { name: 'expires_at' })
  expiresAt!: Date

  @CreatedAt()
  createdAt!: Date
}
