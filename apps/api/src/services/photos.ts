import type { Query } from '../db/index.ts'
import { HttpError } from '../lib/errors.ts'

type Owner = 'update_id' | 'cost_id' | 'request_id'

/** Attaches photos this person just uploaded. Anyone else's, or ones already used, are refused. */
export async function attachPhotos(q: Query, houseId: string, userId: string, ids: string[], owner: Owner, ownerId: string): Promise<void> {
  if (!ids.length) return
  const done = await q(
    `UPDATE photos SET ${owner} = $1 WHERE id = ANY($2::uuid[]) AND house_id = $3 AND uploaded_by = $4 AND num_nonnulls(update_id, cost_id, request_id) = 0 RETURNING id`,
    [ownerId, ids, houseId, userId],
  )
  if (done.length !== new Set(ids).size) throw new HttpError(400, 'VALIDATION', 'A photo is missing. Add it again.')
}

export const photosOf = (table: string, column: Owner) => `ARRAY(SELECT p.id::text FROM photos p WHERE p.${column} = ${table}.id ORDER BY p.created_at)`

/** The kind of picture, read from its first bytes rather than trusted from the sender. */
export function imageType(b: Buffer): string | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  return null
}
