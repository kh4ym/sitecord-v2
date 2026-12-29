import type { Skill } from '@sitecord/shared'
import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm'
import { Moment, Ref } from '../db/columns.ts'
import { House } from '../houses/house.entity.ts'
import { User } from '../users/user.entity.ts'

/** One step of the build. */
@Entity('tasks')
export class Task {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Ref('house_id')
  houseId!: string

  @ManyToOne(() => House, (h) => h.tasks)
  @JoinColumn({ name: 'house_id' })
  house!: Relation<House>

  @Column('text')
  stage!: string

  @Column('text', { default: 'GREY' })
  trade!: Skill

  @Column('text')
  title!: string

  @Column('int')
  sort!: number

  /** Work that gets covered up, so an inspector should see it first. */
  @Column('boolean', { name: 'needs_check', default: false })
  needsCheck!: boolean

  @Moment('done_at')
  doneAt!: Date | null

  @Ref('done_by', { nullable: true })
  doneById!: string | null

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'done_by' })
  doneBy!: Relation<User> | null

  /** The last inspection, if there has been one. */
  @Column('boolean', { nullable: true })
  passed!: boolean | null

  @Column('text', { name: 'check_note', nullable: true })
  checkNote!: string | null

  @Ref('checked_by', { nullable: true })
  checkedById!: string | null

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'checked_by' })
  checkedBy!: Relation<User> | null

  @Moment('checked_at')
  checkedAt!: Date | null

  @Moment('removed_at')
  removedAt!: Date | null
}
