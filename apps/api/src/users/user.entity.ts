import type { Lang } from '@sitecord/shared'
import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn, type Relation } from 'typeorm'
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

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @OneToMany(() => Notification, (n) => n.user)
  notifications!: Relation<Notification>[]
}
