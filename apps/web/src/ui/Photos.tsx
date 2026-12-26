import { Camera, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { t } from '../lib/lang.ts'
import { shrink } from '../lib/photos.ts'
import { cn } from './basics.tsx'

export interface PhotoSet {
  blobs: Blob[]
  /** True while a photo is still being made smaller. */
  busy: boolean
}
export const NO_PHOTOS: PhotoSet = { blobs: [], busy: false }
interface Shot {
  key: string
  url: string
  blob?: Blob
  problem?: string
}
const MAX = 6

/** Chooses photos and makes them small. They are sent with whatever they belong to. */
export function PhotoPicker({ onChange, label = t('Add photos'), error }: { onChange: (p: PhotoSet) => void; label?: string; error?: string }) {
  const [shots, setShots] = useState<Shot[]>([])
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])
  const report = useRef(onChange)
  report.current = onChange
  useEffect(() => report.current({ blobs: shots.flatMap((s) => s.blob ?? []), busy: shots.some((s) => !s.blob && !s.problem) }), [shots])

  const add = (files: FileList | null) => {
    const chosen = [...(files ?? [])].slice(0, MAX - shots.length)
    const fresh = chosen.map((file) => ({ key: crypto.randomUUID(), url: URL.createObjectURL(file) }))
    urls.current.push(...fresh.map((s) => s.url))
    setShots([...shots, ...fresh])
    const patch = (key: string, p: Partial<Shot>) => setShots((all) => all.map((s) => (s.key === key ? { ...s, ...p } : s)))
    chosen.forEach((file, i) => shrink(file).then((blob) => patch(fresh[i]!.key, { blob }), (e: Error) => patch(fresh[i]!.key, { problem: e.message })))
  }
  const failed = shots.find((s) => s.problem)
  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {shots.map((s, i) => (
          <div key={s.key} className={cn('relative aspect-square overflow-hidden rounded-3xl bg-sunken', s.problem && 'ring-2 ring-danger')}>
            <img src={s.url} alt={t('Photo {n}', { n: i + 1 })} className={cn('size-full object-cover transition duration-500', !s.blob && 'opacity-50')} />
            <button type="button" aria-label={t('Remove photo {n}', { n: i + 1 })} onClick={() => setShots(shots.filter((x) => x.key !== s.key))} className="absolute top-0 end-0 grid size-11 place-items-center">
              <span className="grid size-7 place-items-center rounded-full bg-solid text-on-solid">
                <X size={15} aria-hidden />
              </span>
            </button>
          </div>
        ))}
        {shots.length < MAX && (
          <label
            className={cn(
              'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-3xl border border-dashed bg-surface text-center font-bold transition hover:border-accent-text has-focus-visible:outline-3 has-focus-visible:outline-accent-text',
              error ? 'border-danger' : 'border-field',
              shots.length ? 'aspect-square text-sm' : 'col-span-3 min-h-32',
            )}
          >
            <Camera size={26} aria-hidden className="text-accent-text" />
            {shots.length ? t('More') : label}
            <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => (add(e.target.files), (e.target.value = ''))} />
          </label>
        )}
      </div>
      {(failed || error) && (
        <p role="alert" className="mt-2 ms-4 text-sm font-bold text-danger">
          {failed ? failed.problem : error}
        </p>
      )}
    </div>
  )
}

export function PhotoRow({ houseId, ids, alt }: { houseId: string; ids: string[]; alt: string }) {
  if (!ids.length) return null
  return (
    <div className={cn('mt-3 grid gap-2', ids.length === 1 ? 'grid-cols-1' : 'grid-cols-3')}>
      {ids.map((id, i) => (
        <a key={id} href={`/api/houses/${houseId}/photos/${id}`} target="_blank" rel="noreferrer" className={cn('overflow-hidden rounded-3xl bg-sunken', ids.length > 1 && 'aspect-square')}>
          <img src={`/api/houses/${houseId}/photos/${id}`} alt={`${alt}, ${t('Photo {n}', { n: i + 1 })}`} loading="lazy" className={cn('w-full transition duration-700', ids.length === 1 ? 'max-h-96 min-h-24 object-contain' : 'h-full object-cover hover:scale-105')} />
        </a>
      ))}
    </div>
  )
}
