import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm'
import { CreatedAt, Ref } from '../db/columns.ts'
import { House } from '../houses/house.entity.ts'
import { Cost } from '../money/cost.entity.ts'
import { HouseRequest } from '../requests/house-request.entity.ts'
import { User } from '../users/user.entity.ts'
import { SiteUpdate } from '../work/site-update.entity.ts'

/** Belongs to one update, cost or request, or to none until whatever it was taken for is sent. */
@Entity('photos')
export class Photo {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Ref('house_id')
  houseId!: string

  @ManyToOne(() => House)
  @JoinColumn({ name: 'house_id' })
  house!: Relation<House>

  @Ref('uploaded_by')
  uploadedById!: string

  @ManyToOne(() => User)
  @JoinColumn({ name: 'uploaded_by' })
  uploadedBy!: Relation<User>

  @Column('text')
  mime!: string

  /** The picture itself, read only when asked for by name. */
  @Column('bytea', { select: false })
  bytes!: Buffer

  @Ref('update_id', { nullable: true })
  updateId!: string | null

  @ManyToOne(() => SiteUpdate, (u) => u.photos, { nullable: true })
  @JoinColumn({ name: 'update_id' })
  update!: Relation<SiteUpdate> | null

  @Ref('cost_id', { nullable: true })
  costId!: string | null

  @ManyToOne(() => Cost, (c) => c.photos, { nullable: true })
  @JoinColumn({ name: 'cost_id' })
  cost!: Relation<Cost> | null

  @Ref('request_id', { nullable: true })
  requestId!: string | null

  @ManyToOne(() => HouseRequest, (r) => r.photos, { nullable: true })
  @JoinColumn({ name: 'request_id' })
  request!: Relation<HouseRequest> | null

  @CreatedAt()
  createdAt!: Date
}
