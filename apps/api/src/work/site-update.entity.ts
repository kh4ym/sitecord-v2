import type { Skill } from '@sitecord/shared'
import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryColumn, type Relation } from 'typeorm'
import { CreatedAt, Moment, Ref } from '../db/columns.ts'
import { House } from '../houses/house.entity.ts'
import { Photo } from '../photos/photo.entity.ts'
import { User } from '../users/user.entity.ts'

/** News from the site: a note, photos, and any steps it finished. */
@Entity('updates')
export class SiteUpdate {
  @PrimaryColumn('uuid')
  id!: string

  @Ref('house_id')
  houseId!: string

  @ManyToOne(() => House)
  @JoinColumn({ name: 'house_id' })
  house!: Relation<House>

  @Ref('author_id')
  authorId!: string

  @ManyToOne(() => User)
  @JoinColumn({ name: 'author_id' })
  author!: Relation<User>

  /** The work it is about, or null for general news. */
  @Column('text', { nullable: true })
  trade!: Skill | null

  @Column('text')
  body!: string

  @Column('int', { nullable: true })
  workers!: number | null

  @Column('text', { array: true, default: () => "'{}'" })
  finished!: string[]

  /** When it was written, if it had to wait for a signal before it could be sent. */
  @Moment('written_at')
  writtenAt!: Date | null

  @Moment('edited_at')
  editedAt!: Date | null

  @CreatedAt()
  createdAt!: Date

  @OneToMany(() => Photo, (p) => p.update)
  photos!: Relation<Photo>[]
}
