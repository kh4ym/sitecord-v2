// Two languages, one source. English text is the key, so a missing Urdu line fails the type check.
import { UR } from './urdu.ts'

export type Lang = 'en' | 'ur'
export type Key = keyof typeof UR
export type Params = Record<string, string | number | string[]>
/** A sentence saved as its template and its parts, so each reader sees it in their own language. */
export interface Msg {
  t: Key
  p?: Params
}
/** Either something a person typed, shown as it is, or one of our sentences. */
export type Text = string | Msg

/** Our own words (roles, stages, steps, errors) in the given language. Anything unknown stays as it is. */
export const word = (lang: Lang, text: string): string => (lang === 'ur' && Object.hasOwn(UR, text) ? UR[text as Key] : text)

/**
 * Fills a sentence in. {name} is shown as it is, {$step} is one of our words and is translated,
 * {~role} is the same but starts small in English, and {#money} is an amount in paisa.
 */
export function say(lang: Lang, text: Text): string {
  if (typeof text === 'string') return text
  return word(lang, text.t).replace(/\{([$~#]?)(\w+)\}/g, (_, how: string, name: string) => {
    const value = text.p?.[name] ?? ''
    const one = (v: string | number) => {
      if (how === '#') return formatMoney(Number(v), lang)
      const w = how ? word(lang, String(v)) : String(v)
      return how === '~' && lang === 'en' ? w.charAt(0).toLowerCase() + w.slice(1) : w
    }
    const filled = Array.isArray(value) ? value.map(one).join(lang === 'ur' ? '، ' : ', ') : one(value)
    // Keeps an English name inside an Urdu sentence from shuffling the words around it.
    return lang === 'ur' ? `\u2068${filled}\u2069` : filled
  })
}

const short = (n: number) => String(Number(n.toFixed(2)))
/** 1800000000 paisa -> "Rs 1.8 crore" */
export function formatMoney(paisa: number, lang: Lang = 'en'): string {
  const rupees = Math.round(paisa / 100)
  const [n, unit] = rupees >= 9_999_500 ? [short(rupees / 1e7), 'crore'] : rupees >= 100_000 ? [short(rupees / 1e5), 'lakh'] : [rupees.toLocaleString('en-IN'), '']
  if (lang === 'ur') return `${n} ${unit === 'crore' ? 'کروڑ ' : unit === 'lakh' ? 'لاکھ ' : ''}روپے`
  return `Rs ${n}${unit && ` ${unit}`}`
}

/** Urdu and Arabic keyboards type their own digits. */
export const latinDigits = (text: string) => text.replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 15))
