import { Column, Entity, OneToMany, PrimaryGeneratedColumn, type Relation } from 'typeorm'
import { CreatedAt, Moment, Paisa } from '../db/columns.ts'
import { Task } from '../work/task.entity.ts'
import { HouseMember } from './house-member.entity.ts'

@Entity('houses')
export class House {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column('text')
  name!: string

  @Column('text', { default: '' })
  area!: string

  @Column('text')
  city!: string

  @Column('int', { name: 'width_ft' })
  widthFt!: number

  @Column('int', { name: 'depth_ft' })
  depthFt!: number

  @Column('int')
  floors!: number

  @Column('int', { name: 'stage_index', default: 0 })
  stageIndex!: number

  @Column('int', { name: 'stage_progress', default: 0 })
  stageProgress!: number

  @Column('int', { default: 0 })
  percent!: number

  @Paisa({ name: 'budget_paisa', nullable: true })
  budgetPaisa!: number | null

  @Column('double precision', { name: 'site_lat', nullable: true })
  siteLat!: number | null

  @Column('double precision', { name: 'site_lng', nullable: true })
  siteLng!: number | null

  /** Whether the starting point of the build has been recorded. */
  @Column('boolean', { name: 'start_set', default: false })
  startSet!: boolean

  @Column('boolean', { name: 'setup_hidden', default: false })
  setupHidden!: boolean

  /** Added by a contractor who hasn't handed it to its owner yet. */
  @Column('boolean', { name: 'for_client', default: false })
  forClient!: boolean

  /** The owner chose to build without an inspector. */
  @Column('boolean', { name: 'skip_inspector', default: false })
  skipInspector!: boolean

  /** The owner has no contractor and reports the work themselves. */
  @Column('boolean', { name: 'self_run', default: false })
  selfRun!: boolean

  @Moment('archived_at')
  archivedAt!: Date | null

  @CreatedAt()
  createdAt!: Date

  @OneToMany(() => HouseMember, (m) => m.house)
  members!: Relation<HouseMember>[]

  @OneToMany(() => Task, (t) => t.house)
  tasks!: Relation<Task>[]
}
