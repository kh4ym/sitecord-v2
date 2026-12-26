// Turning alerts on for this device, and moving to the right page when one is tapped.
import { useSyncExternalStore } from 'react'
import { wasShown } from '../ui/Toasts.tsx'
import { api } from './api.ts'

const apple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
export type Alerts = 'on' | 'off' | 'blocked' | 'install' | 'unsupported'

const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const OWNER = 'alerts-for'
const owner = {
  get: () => {
    try {
      return localStorage.getItem(OWNER)
    } catch {
      return null
    }
  },
  set: (id: string | null) => {
    try {
      if (id) localStorage.setItem(OWNER, id)
      else localStorage.removeItem(OWNER)
    } catch {
      // Without storage, alerts just need turning on again next time.
    }
  },
}

let state: Alerts = supported ? 'off' : apple && !installed ? 'install' : 'unsupported'
const listeners = new Set<() => void>()
const set = (next: Alerts) => {
  state = next
  listeners.forEach((fn) => fn())
}
export const useAlerts = () => useSyncExternalStore((fn) => (listeners.add(fn), () => void listeners.delete(fn)), () => state)

async function subscribe() {
  const { key } = await api<{ key: string }>('/push')
  const worker = await navigator.serviceWorker.ready
  const old = await worker.pushManager.getSubscription()
  const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
  const same = old?.options.applicationServerKey && String(new Uint8Array(old.options.applicationServerKey)) === String(bytes)
  if (old && !same) await old.unsubscribe()
  const sub = old && same ? old : await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes })
  const { endpoint, keys } = sub.toJSON()
  await api('/push', { method: 'PUT', body: { endpoint, keys } })
}

/** After signing in: carries on if this same person had alerts on here before. */
export async function resumeAlerts(userId: string) {
  if (!supported) return
  if (Notification.permission === 'denied') return set('blocked')
  if (Notification.permission !== 'granted' || owner.get() !== userId) return set('off')
  set('on')
  await subscribe().catch(() => {}) // offline: the last registration still stands
}
export async function turnOn(userId: string) {
  const answer = await Notification.requestPermission()
  if (answer !== 'granted') return set(answer === 'denied' ? 'blocked' : 'off')
  await subscribe()
  owner.set(userId)
  set('on')
}
export async function turnOff() {
  await api('/push', { method: 'DELETE' })
  owner.set(null)
  set('off')
  const worker = await navigator.serviceWorker.ready
  await (await worker.pushManager.getSubscription())?.unsubscribe()
}

export function startWorker(go: (link: string) => void) {
  if (!('serviceWorker' in navigator)) return
  navigator.serviceWorker.register('/sw.js').catch(() => {})
  navigator.serviceWorker.addEventListener('message', async (e) => {
    if (typeof e.data?.go === 'string' && e.data.go.startsWith('/')) go(e.data.go)
    if (typeof e.data?.shown !== 'string') return
    // The live message usually wins the race against the push; give it a moment if it hasn't.
    if (!wasShown(e.data.shown)) await new Promise((ok) => setTimeout(ok, 800))
    e.ports[0]?.postMessage(wasShown(e.data.shown))
  })
}

// Android and desktop browsers offer to install the app; keep the offer for our own button.
interface InstallOffer extends Event {
  prompt(): Promise<void>
}
let offer: InstallOffer | null = null
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  offer = e as InstallOffer
  offerListeners.forEach((fn) => fn())
})
addEventListener('appinstalled', () => {
  offer = null
  offerListeners.forEach((fn) => fn())
})
const offerListeners = new Set<() => void>()
export const useInstallOffer = () => useSyncExternalStore((fn) => (offerListeners.add(fn), () => void offerListeners.delete(fn)), () => offer)
export const appleNotInstalled = apple && !installed
