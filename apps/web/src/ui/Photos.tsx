import { Camera, LoaderCircle, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { sendPhoto } from '../lib/api.ts'
import { shrink } from '../lib/photos.ts'
import { cn } from './basics.tsx'

export interface PhotoSet {
  ids: string[]
  /** True while any photo is still on its way. */
  sending: boolean
}
export const NO_PHOTOS: PhotoSet = { ids: [], sending: false }
interface Shot {
  key: string
  url: string
  id?: string
  file: File
  problem?: string
}
const MAX = 6

/** Photos upload as soon as they are chosen, so posting feels instant. */
export function PhotoPicker({ houseId, onChange, label = 'Add photos', error }: { houseId: string; onChange: (p: PhotoSet) => void; label?: string; error?: string }) {
  const [shots, setShots] = useState<Shot[]>([])
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])
  const report = useRef(onChange)
  report.current = onChange
  useEffect(() => report.current({ ids: shots.flatMap((s) => s.id ?? []), sending: shots.some((s) => !s.id && !s.problem) }), [shots])

  const patch = (key: string, p: Partial<Shot>) => setShots((all) => all.map((s) => (s.key === key ? { ...s, ...p } : s)))
  const upload = async (shot: Shot) => {
    patch(shot.key, { problem: undefined })
    try {
      patch(shot.key, { id: await sendPhoto(houseId, await shrink(shot.file)) })
    } catch (e) {
      patch(shot.key, { problem: (e as Error).message })
    }
  }
  const add = (files: FileList | null) => {
    const fresh = [...(files ?? [])].slice(0, MAX - shots.length).map((file) => ({ key: crypto.randomUUID(), url: URL.createObjectURL(file), file }))
    urls.current.push(...fresh.map((s) => s.url))
    setShots([...shots, ...fresh])
    fresh.forEach(upload)
  }
  const failed = shots.find((s) => s.problem)
  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {shots.map((s, i) => (
          <div key={s.key} className="relative aspect-square overflow-hidden rounded-3xl bg-sunken">
            <img src={s.url} alt={`Photo ${i + 1}`} className={cn('size-full object-cover transition duration-500', !s.id && 'opacity-50')} />
            {!s.id && !s.problem && <LoaderCircle aria-label="Sending" className="absolute inset-0 m-auto animate-spin" />}
            {s.problem && (
              <button type="button" onClick={() => upload(s)} className="absolute inset-0 bg-danger-soft/90 p-2 text-sm font-bold text-danger">
                Try again
              </button>
            )}
            <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setShots(shots.filter((x) => x.key !== s.key))} className="absolute top-0 right-0 grid size-11 place-items-center">
              <span className="grid size-7 place-items-center rounded-full bg-solid text-on-solid">
                <X size={15} aria-hidden />
              </span>
            </button>
          </div>
        ))}
        {shots.length < MAX && (
          <label
            className={cn(
              'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-3xl border border-dashed bg-surface font-bold transition hover:border-accent-text has-focus-visible:outline-3 has-focus-visible:outline-accent-text',
              error ? 'border-danger' : 'border-field',
              shots.length ? 'aspect-square text-sm' : 'col-span-3 min-h-32',
            )}
          >
            <Camera size={26} aria-hidden className="text-accent-text" />
            {shots.length ? 'More' : label}
            <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => (add(e.target.files), (e.target.value = ''))} />
          </label>
        )}
      </div>
      {(failed || error) && (
        <p role="alert" className="mt-2 ml-4 text-sm font-bold text-danger">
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
          <img src={`/api/houses/${houseId}/photos/${id}`} alt={`${alt}, photo ${i + 1}`} loading="lazy" className={cn('w-full transition duration-700', ids.length === 1 ? 'max-h-96 min-h-24 object-contain' : 'h-full object-cover hover:scale-105')} />
        </a>
      ))}
    </div>
  )
}
