import type { RequestKind, RequestStatus } from '@sitecord/shared'
import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryColumn, type Relation } from 'typeorm'
import { CreatedAt, Moment, Paisa, Ref } from '../db/columns.ts'
import { House } from '../houses/house.entity.ts'
import { Photo } from '../photos/photo.entity.ts'
import { User } from '../users/user.entity.ts'
import { RequestMessage } from './request-message.entity.ts'

/** A question, a problem, or something that needs the owner's yes or no. */
@Entity('requests')
export class HouseRequest {
  @PrimaryColumn('uuid')
  id!: string

  @Ref('house_id')
  houseId!: string

  @ManyToOne(() => House)
  @JoinColumn({ name: 'house_id' })
  house!: Relation<House>

  @Column('text')
  kind!: RequestKind

  @Column('text')
  title!: string

  @Column('text')
  body!: string

  @Paisa({ name: 'amount_paisa', nullable: true })
  amountPaisa!: number | null

  @Column('text', { default: 'OPEN' })
  status!: RequestStatus

  @Ref('author_id')
  authorId!: string

  @ManyToOne(() => User)
  @JoinColumn({ name: 'author_id' })
  author!: Relation<User>

  @Ref('decided_by', { nullable: true })
  decidedById!: string | null

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'decided_by' })
  decidedBy!: Relation<User> | null

  @Moment('decided_at')
  decidedAt!: Date | null

  @CreatedAt()
  createdAt!: Date

  @OneToMany(() => RequestMessage, (m) => m.request)
  messages!: Relation<RequestMessage>[]

  @OneToMany(() => Photo, (p) => p.request)
  photos!: Relation<Photo>[]
}
