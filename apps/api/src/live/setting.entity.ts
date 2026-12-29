import { Column, Entity, PrimaryColumn } from 'typeorm'

/** Things the app makes once and has to remember. */
@Entity('settings')
export class Setting {
  @PrimaryColumn('text')
  name!: string

  @Column('jsonb')
  value!: unknown
}
