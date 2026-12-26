import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'
const system = matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()
const saved = () => {
  try {
    return localStorage.getItem('theme') as Theme | null
  } catch {
    return null
  }
}
let theme: Theme = saved() ?? (system.matches ? 'dark' : 'light')

function apply(next: Theme) {
  theme = next
  document.documentElement.dataset.theme = next
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', next === 'dark' ? '#0b0c14' : '#f4f2ee')
  listeners.forEach((fn) => fn())
}
apply(theme)
system.addEventListener('change', (e) => !saved() && apply(e.matches ? 'dark' : 'light'))

export const getTheme = () => theme
export const subscribeTheme = (fn: () => void) => (listeners.add(fn), () => void listeners.delete(fn))
export const useTheme = () => useSyncExternalStore(subscribeTheme, getTheme)
export function toggleTheme() {
  const next = theme === 'dark' ? 'light' : 'dark'
  try {
    localStorage.setItem('theme', next)
  } catch {
    // Private windows may refuse storage; the choice then lasts until the page closes.
  }
  apply(next)
}
