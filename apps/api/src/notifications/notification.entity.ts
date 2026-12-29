import type { Msg, Text } from '@sitecord/shared'
import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm'
import { CreatedAt, Moment, Ref } from '../db/columns.ts'
import { House } from '../houses/house.entity.ts'
import { User } from '../users/user.entity.ts'

@Entity('notifications')
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Ref('user_id')
  userId!: string

  @ManyToOne(() => User, (u) => u.notifications, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: Relation<User>

  @Ref('house_id', { nullable: true })
  houseId!: string | null

  @ManyToOne(() => House, { nullable: true })
  @JoinColumn({ name: 'house_id' })
  house!: Relation<House> | null

  @Column('text')
  title!: string

  @Column('text', { nullable: true })
  body!: string | null

  /** The sentence and its blanks, so each reader sees it in their own language. */
  @Column('jsonb', { nullable: true })
  msg!: { title: Msg; body: Text | null } | null

  @Column('text', { nullable: true })
  link!: string | null

  @Moment('read_at')
  readAt!: Date | null

  @CreatedAt()
  createdAt!: Date
}
