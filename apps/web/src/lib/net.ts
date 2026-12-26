// Whether SiteCord can be reached right now, judged by what actually happened rather than by signal bars.
import { useSyncExternalStore } from 'react'

let online = navigator.onLine
const listeners = new Set<() => void>()
export function setOnline(next: boolean) {
  if (next === online) return
  online = next
  listeners.forEach((fn) => fn())
}
addEventListener('offline', () => setOnline(false))
export const isOnline = () => online
export const onNetChange = (fn: () => void) => (listeners.add(fn), () => void listeners.delete(fn))
export const useOnline = () => useSyncExternalStore(onNetChange, isOnline)
