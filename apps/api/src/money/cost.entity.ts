import type { CostCategory, Decision } from '@sitecord/shared'
import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryColumn, type Relation } from 'typeorm'
import { CreatedAt, Moment, Paisa, Ref } from '../db/columns.ts'
import { House } from '../houses/house.entity.ts'
import { Photo } from '../photos/photo.entity.ts'
import { HouseRequest } from '../requests/house-request.entity.ts'
import { User } from '../users/user.entity.ts'

@Entity('costs')
export class Cost {
  @PrimaryColumn('uuid')
  id!: string

  @Ref('house_id')
  houseId!: string

  @ManyToOne(() => House)
  @JoinColumn({ name: 'house_id' })
  house!: Relation<House>

  @Column('text')
  what!: string

  @Column('text')
  category!: CostCategory

  @Paisa({ name: 'amount_paisa' })
  amountPaisa!: number

  @Column('date', { name: 'spent_on' })
  spentOn!: string

  @Column('text')
  status!: Decision

  /** Why it was declined. */
  @Column('text', { nullable: true })
  note!: string | null

  @Ref('added_by')
  addedById!: string

  @ManyToOne(() => User)
  @JoinColumn({ name: 'added_by' })
  addedBy!: Relation<User>

  @Ref('decided_by', { nullable: true })
  decidedById!: string | null

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'decided_by' })
  decidedBy!: Relation<User> | null

  @Moment('decided_at')
  decidedAt!: Date | null

  /** The agreed extra this pays for, if any. */
  @Ref('request_id', { nullable: true })
  requestId!: string | null

  @ManyToOne(() => HouseRequest, { nullable: true })
  @JoinColumn({ name: 'request_id' })
  request!: Relation<HouseRequest> | null

  @CreatedAt()
  createdAt!: Date

  @OneToMany(() => Photo, (p) => p.cost)
  photos!: Relation<Photo>[]
}
