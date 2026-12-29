import type { Decision, Role } from '@sitecord/shared'
import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm'
import { CreatedAt, Ref } from '../db/columns.ts'
import { House } from '../houses/house.entity.ts'
import { User } from '../users/user.entity.ts'

/** Someone who wants to join a house, or has been asked to. */
@Entity('joins')
export class JoinRequest {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Ref('house_id')
  houseId!: string

  @ManyToOne(() => House)
  @JoinColumn({ name: 'house_id' })
  house!: Relation<House>

  @Ref('user_id')
  userId!: string

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user!: Relation<User>

  @Column('text')
  role!: Role

  /** Who has to answer. */
  @Column('text')
  awaiting!: 'OWNER' | 'PERSON'

  @Column('text', { nullable: true })
  note!: string | null

  @Column('text', { default: 'PENDING' })
  status!: Decision

  @CreatedAt()
  createdAt!: Date
}
