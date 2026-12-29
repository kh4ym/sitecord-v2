import type { Role, Trade, Skill } from '@sitecord/shared'
import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from 'typeorm'
import { Ref } from '../db/columns.ts'
import { House } from '../houses/house.entity.ts'
import { User } from '../users/user.entity.ts'

/** An invite link only lets someone ask to join; the owner still has to say yes. */
@Entity('invites')
export class Invite {
  @PrimaryColumn('text')
  token!: string

  @Ref('house_id')
  houseId!: string

  @ManyToOne(() => House)
  @JoinColumn({ name: 'house_id' })
  house!: Relation<House>

  @Column('text')
  role!: Role

  /** What kind of contractor. Null for everyone else. */
  @Column('text', { nullable: true })
  trade!: Trade | null

  /** The work an overall contractor was given, or null for all of it. */
  @Column('text', { array: true, nullable: true })
  scopes!: Skill[] | null

  @Ref('created_by')
  createdById!: string

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy!: Relation<User>

  @Column('timestamptz', { name: 'expires_at' })
  expiresAt!: Date
}
