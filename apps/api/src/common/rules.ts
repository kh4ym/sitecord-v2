// The rules DTOs are built from. The web app checks the same limits with the shared Zod schemas;
// test/dto.test.ts fails if the two ever disagree.
import { applyDecorators } from '@nestjs/common'
import { Transform, Type } from 'class-transformer'
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested, registerDecorator, type ValidationArguments } from 'class-validator'
import { z } from 'zod'

/** Text without the spaces around it. The first broken rule is the one shown, so the friendliest comes first. */
export function Words({ min = 0, max, short, long, tidy }: { min?: number; max: number; short?: string; long?: string; tidy?: (s: string) => string }) {
  return applyDecorators(
    Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)),
    ...(min ? [MinLength(min, { message: short })] : []),
    MaxLength(max, { message: long }),
    IsString(),
    ...(tidy ? [Transform(({ value }) => (typeof value === 'string' ? tidy(value.trim()) : value))] : []),
  )
}
/** Text kept exactly as typed, such as a password. */
export const Exactly = ({ min, max, short }: { min: number; max: number; short?: string }) => applyDecorators(MinLength(min, { message: short }), MaxLength(max), IsString())

export const Email = () =>
  applyDecorators(
    Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)),
    Matches(z.regexes.email, { message: 'Enter a valid email' }),
    IsString(),
  )

export const Whole = ({ min, max, low, high }: { min: number; max: number; low?: string; high?: string }) => applyDecorators(Min(min, { message: low }), Max(max, { message: high }), IsInt())
export const Between = (min: number, max: number) => applyDecorators(Min(min), Max(max), IsNumber())
export const YesNo = () => IsBoolean()
export const OneOf = (values: readonly string[]) => IsIn(values)
/** A list where every one is from the given values. */
export const Some = (values: readonly string[], short: string) => applyDecorators(ArrayMinSize(1, { message: short }), ArrayMaxSize(values.length), IsIn(values, { each: true }), IsArray())
export const Id = () => IsUUID('all', { message: 'Not found' })
export const Ids = (max: number, long?: string) => applyDecorators(ArrayMaxSize(max, { message: long }), IsUUID('all', { each: true, message: 'Not found' }), IsArray())
export const Day = (message: string) => applyDecorators(Matches(z.regexes.date, { message }), IsString())
export const Instant = () => applyDecorators(Matches(z.regexes.datetime({})), IsString())
export const Part = (type: () => new () => object) => applyDecorators(ValidateNested(), Type(type), Check((_, v) => typeof v === 'object' && !Array.isArray(v), 'Not found'))

/** May be left out, but not sent empty. */
export const Optional = () => ValidateIf((_, v) => v !== undefined)
/** May be null. */
export const OrNull = () => ValidateIf((_, v) => v !== null)

/** A rule that looks at the whole form. */
export const Check =
  <T extends object>(ok: (form: T, value: any) => boolean, message: string): PropertyDecorator =>
  (target, propertyName) =>
    registerDecorator({ target: target.constructor, propertyName: propertyName as string, options: { message }, validator: { validate: (v: unknown, a?: ValidationArguments) => ok(a!.object as T, v) } })
