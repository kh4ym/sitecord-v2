import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from 'typeorm'
import { CreatedAt, Ref } from '../db/columns.ts'
import { User } from '../users/user.entity.ts'

/** A code sent by email, waiting to be typed in. Neither the code nor the token that goes with it is kept, only hashes. */
@Entity('email_codes')
export class EmailCode {
  @PrimaryColumn('text', { name: 'token_hash' })
  tokenHash!: string

  @Column('text')
  email!: string

  /** Who is signing in, or null while this is a new account. */
  @Ref('user_id', { nullable: true })
  userId!: string | null

  @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: Relation<User> | null

  @Column('text', { nullable: true })
  name!: string | null

  @Column('text', { name: 'password_hash', nullable: true, select: false })
  passwordHash!: string | null

  @Column('text', { name: 'code_hash' })
  codeHash!: string

  @Column('int', { default: 0 })
  tries!: number

  @Column('int', { default: 1 })
  sends!: number

  @CreatedAt('sent_at')
  sentAt!: Date

  @Column('timestamptz', { name: 'expires_at' })
  expiresAt!: Date

  @CreatedAt()
  createdAt!: Date
}
