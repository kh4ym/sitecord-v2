import type { Role, Trade, Skill } from '@sitecord/shared'
import { Column, Entity, IsNull, JoinColumn, ManyToOne, PrimaryColumn, type EntityManager, type Relation } from 'typeorm'
import { CreatedAt, Moment } from '../db/columns.ts'
import { User } from '../users/user.entity.ts'
import { House } from './house.entity.ts'

/** Who belongs to which house, and as what. Someone who leaves keeps their row, with the day they left. */
@Entity('house_members')
export class HouseMember {
  @PrimaryColumn('uuid', { name: 'house_id' })
  houseId!: string

  @ManyToOne(() => House, (h) => h.members)
  @JoinColumn({ name: 'house_id' })
  house!: Relation<House>

  @PrimaryColumn('uuid', { name: 'user_id' })
  userId!: string

  @ManyToOne(() => User, (u) => u.houses)
  @JoinColumn({ name: 'user_id' })
  user!: Relation<User>

  @Column('text')
  role!: Role

  /** What kind of contractor. Null for everyone else. */
  @Column('text', { nullable: true })
  trade!: Trade | null

  /** The work an overall contractor was given, or null for all of it. */
  @Column('text', { array: true, nullable: true })
  scopes!: Skill[] | null

  @CreatedAt('joined_at')
  joinedAt!: Date

  @Moment('removed_at')
  removedAt!: Date | null
}

/** Everyone on a house now: the owner first, then in the order they joined. */
export async function currentMembers(db: EntityManager, houseId: string): Promise<HouseMember[]> {
  const all = await db.find(HouseMember, { where: { houseId, removedAt: IsNull() }, relations: { user: true }, order: { joinedAt: 'ASC' } })
  return [...all.filter((m) => m.role === 'OWNER'), ...all.filter((m) => m.role !== 'OWNER')]
}
