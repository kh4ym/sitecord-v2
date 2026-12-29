import type { Lang } from '@sitecord/shared'
import { Column, Entity, OneToMany, PrimaryGeneratedColumn, type Relation } from 'typeorm'
import { Session } from '../auth/session.entity.ts'
import { CreatedAt } from '../db/columns.ts'
import { HouseMember } from '../houses/house-member.entity.ts'
import { Notification } from '../notifications/notification.entity.ts'

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column('text', { unique: true })
  email!: string

  @Column('text')
  name!: string

  /** Left out of every query unless asked for by name, so it can't be sent to anyone by accident. */
  @Column('text', { name: 'password_hash', select: false })
  passwordHash!: string

  @Column('text', { default: 'en' })
  language!: Lang

  @CreatedAt()
  createdAt!: Date

  @OneToMany(() => Session, (s) => s.user)
  sessions!: Relation<Session>[]

  @OneToMany(() => HouseMember, (m) => m.user)
  houses!: Relation<HouseMember>[]

  @OneToMany(() => Notification, (n) => n.user)
  notifications!: Relation<Notification>[]
}
