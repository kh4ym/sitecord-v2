import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from 'typeorm'
import { CreatedAt, Ref } from '../db/columns.ts'
import { User } from '../users/user.entity.ts'
import { HouseRequest } from './house-request.entity.ts'

@Entity('request_messages')
export class RequestMessage {
  @PrimaryColumn('uuid')
  id!: string

  @Ref('request_id')
  requestId!: string

  @ManyToOne(() => HouseRequest, (r) => r.messages)
  @JoinColumn({ name: 'request_id' })
  request!: Relation<HouseRequest>

  @Ref('author_id')
  authorId!: string

  @ManyToOne(() => User)
  @JoinColumn({ name: 'author_id' })
  author!: Relation<User>

  @Column('text')
  body!: string

  @CreatedAt()
  createdAt!: Date
}
