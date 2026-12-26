import type { z } from 'zod'
import { tw } from './lang.ts'

/** Checks a form with the server's own rules, so mistakes show at once, with or without a signal. */
export function problemsIn(schema: z.ZodType, input: unknown): Record<string, string> | null {
  const result = schema.safeParse(input)
  if (result.success) return null
  const problems: Record<string, string> = {}
  for (const issue of result.error.issues) problems[String(issue.path[0])] ??= tw(issue.message)
  return problems
}
/** Stands in for photos that have no id until they are sent. */
export const placeholders = (blobs: Blob[]) => blobs.map(() => crypto.randomUUID())
