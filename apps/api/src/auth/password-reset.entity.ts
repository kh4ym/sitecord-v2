import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from 'typeorm'
import { CreatedAt, Ref } from '../db/columns.ts'
import { User } from '../users/user.entity.ts'

/** A link for choosing a new password. Works once, for half an hour. Only a hash of it is kept. */
@Entity('password_resets')
export class PasswordReset {
  @PrimaryColumn('text', { name: 'token_hash' })
  tokenHash!: string

  @Ref('user_id')
  userId!: string

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: Relation<User>

  @Column('timestamptz', { name: 'expires_at' })
  expiresAt!: Date

  @CreatedAt()
  createdAt!: Date
}
