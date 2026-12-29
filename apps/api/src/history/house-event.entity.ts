import type { Msg } from '@sitecord/shared'
import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm'
import { CreatedAt, Ref } from '../db/columns.ts'
import { House } from '../houses/house.entity.ts'
import { User } from '../users/user.entity.ts'

/** The permanent history. The database refuses to change or remove a row. */
@Entity('events')
export class HouseEvent {
  @PrimaryGeneratedColumn('identity', { type: 'bigint', generatedIdentity: 'ALWAYS' })
  id!: string

  @Ref('house_id')
  houseId!: string

  @ManyToOne(() => House)
  @JoinColumn({ name: 'house_id' })
  house!: Relation<House>

  @Ref('actor_id')
  actorId!: string

  @ManyToOne(() => User)
  @JoinColumn({ name: 'actor_id' })
  actor!: Relation<User>

  @Column('text')
  text!: string

  @Column('boolean', { name: 'about_money', default: false })
  aboutMoney!: boolean

  @Column('jsonb', { nullable: true })
  msg!: Msg | null

  @CreatedAt()
  createdAt!: Date
}
