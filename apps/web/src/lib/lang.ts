import { formatMoney, say, word, type Key, type Lang, type Msg, type Params, type Text } from '@sitecord/shared'
import { useSyncExternalStore } from 'react'

const listeners = new Set<() => void>()
const root = document.documentElement
let lang: Lang = root.lang === 'ur' ? 'ur' : 'en'
/** Urdu letterforms are only downloaded by people who read Urdu. */
const fonts = () => lang === 'ur' && import('../urdu-fonts.ts')
fonts()

export const getLang = () => lang
export const subscribeLang = (fn: () => void) => (listeners.add(fn), () => void listeners.delete(fn))
export const useLang = () => useSyncExternalStore(subscribeLang, getLang)
/** Whether this person picked a language on this device, rather than getting the default. */
export const choseLang = () => {
  try {
    return localStorage.getItem('lang') !== null
  } catch {
    return false
  }
}
export function setLang(next: Lang) {
  try {
    localStorage.setItem('lang', next)
  } catch {
    // Private windows may refuse storage; the choice then lasts until the page closes.
  }
  if (next === lang) return
  lang = next
  root.lang = next
  root.dir = next === 'ur' ? 'rtl' : 'ltr'
  fonts()
  listeners.forEach((fn) => fn())
}

/** A sentence in the current language. The whole app redraws when the language changes. */
export const t = (key: Key, p?: Params) => say(lang, { t: key, p })
/** Our own words that arrive as data: roles, stages, steps, cities and errors. */
export const tw = (text: string) => word(lang, text)
/** A saved sentence, or something a person typed. */
export const tm = (text: Text | Msg) => say(lang, text)
export const money = (paisa: number) => formatMoney(paisa, lang)
export const list = (parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(lang === 'ur' ? '، ' : ', ')
/** Names come in either script; each gets the letterforms and spacing made for it. */
export const scriptOf = (text: string): Lang => (/[\u0600-\u06ff]/.test(text) ? 'ur' : 'en')
