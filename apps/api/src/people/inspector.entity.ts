import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn, type Relation } from 'typeorm'
import { Paisa } from '../db/columns.ts'
import { User } from '../users/user.entity.ts'

@Entity('inspectors')
export class Inspector {
  @PrimaryColumn('uuid', { name: 'user_id' })
  userId!: string

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: Relation<User>

  @Column('text')
  city!: string

  @Column('int')
  years!: number

  @Paisa({ name: 'fee_paisa' })
  feePaisa!: number

  @Column('text')
  licence!: string

  @Column('text')
  about!: string

  @Column('boolean', { default: true })
  listed!: boolean
}
