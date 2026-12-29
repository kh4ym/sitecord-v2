import { Column, CreateDateColumn, type ColumnOptions } from 'typeorm'

/** Money is a whole number of paisa. PostgreSQL sends such big numbers as text, so they are read back as numbers. */
export const Paisa = (options: ColumnOptions = {}) =>
  Column('bigint', { ...options, transformer: { to: (v?: number | null) => v, from: (v: string | number | null) => (v === null ? null : Number(v)) } })

/** A moment that may not have come yet. */
export const Moment = (name: string) => Column('timestamptz', { name, nullable: true })

export const CreatedAt = (name = 'created_at') => CreateDateColumn({ name, type: 'timestamptz' })

/** The id of someone or something else. Every one of them is a foreign key in the database. */
export const Ref = (name: string, options: ColumnOptions = {}) => Column('uuid', { ...options, name })
