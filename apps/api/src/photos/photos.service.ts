import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { can, type HouseSummary } from '@sitecord/shared'
import { In, IsNull, Repository, type EntityManager } from 'typeorm'
import { conflict, forbidden, notFound, HttpError } from '../lib/errors.ts'
import { Photo } from './photo.entity.ts'

const MAX_PHOTOS = 5000 // about 2 GB at most for one house
const LOOSE = { updateId: IsNull(), costId: IsNull(), requestId: IsNull() }

/** For lists: the ids of the photos belonging to each row, oldest first. */
export const photosOf = (row: string, column: 'update_id' | 'cost_id' | 'request_id') => `ARRAY(SELECT p.id::text FROM photos p WHERE p.${column} = ${row}.id ORDER BY p.created_at)`

/** The kind of picture, read from its first bytes rather than trusted from the sender. */
function imageType(b: Buffer): string | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  return null
}

@Injectable()
export class PhotosService {
  constructor(@InjectRepository(Photo) private readonly photos: Repository<Photo>) {}

  /** Keeps a photo that isn't part of anything yet. It is attached when the update, cost or request is sent. */
  async add(userId: string, houseId: string, sent: unknown): Promise<string> {
    const bytes = Buffer.isBuffer(sent) ? sent : Buffer.alloc(0)
    const mime = imageType(bytes)
    if (!mime) throw new HttpError(400, 'VALIDATION', 'That file is not a photo')
    if ((await this.photos.countBy({ houseId })) >= MAX_PHOTOS) throw conflict('This house has reached its limit of 5,000 photos')
    const { identifiers } = await this.photos.insert({ houseId, uploadedById: userId, mime, bytes })
    return identifiers[0]!.id as string
  }

  /** Attaches photos this person just uploaded. Anyone else's, or ones already used, are refused. */
  async attach(tx: EntityManager, houseId: string, userId: string, ids: string[], to: { updateId: string } | { costId: string } | { requestId: string }): Promise<void> {
    if (!ids.length) return
    const { affected } = await tx.update(Photo, { id: In(ids), houseId, uploadedById: userId, ...LOOSE }, to)
    if (affected !== new Set(ids).size) throw new HttpError(400, 'VALIDATION', 'A photo is missing. Add it again.')
  }

  async read(userId: string, house: HouseSummary, id: string): Promise<{ mime: string; bytes: Buffer }> {
    const p = await this.photos.findOne({ where: { id, houseId: house.id }, relations: { request: true }, select: { id: true, mime: true, bytes: true, uploadedById: true, updateId: true, costId: true, requestId: true, request: { id: true, amountPaisa: true } } })
    if (!p) throw notFound('Photo not found')
    const mine = p.uploadedById === userId
    const loose = !p.updateId && !p.costId && !p.requestId
    const priced = p.request !== null && p.request.amountPaisa !== null
    if ((p.costId && !can(house.role, 'viewBudget') && !mine) || (priced && !can(house.role, 'viewMoney')) || (loose && !mine)) throw forbidden()
    return { mime: p.mime, bytes: Buffer.from(p.bytes) }
  }

  /** Photos that were uploaded a day ago but never sent with anything. */
  async clearLoose(): Promise<void> {
    await this.photos.createQueryBuilder().delete().where(LOOSE).andWhere("created_at < now() - interval '1 day'").execute()
  }
}
