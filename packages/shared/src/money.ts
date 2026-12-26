import { latinDigits } from './i18n.ts'

// Money is stored in whole paisa, and read the way people in Pakistan say it: lakh and crore.
const UNITS: [RegExp, number][] = [
  [/^(crores?|cr|کروڑ)$/, 1e7],
  [/^(lakhs?|lacs?|لاکھ)$/, 1e5],
  [/^(thousand|hazar|k|ہزار)$/, 1e3],
]

/** Reads "1,80,00,000", "1.8 crore", "80 lakh" or "۸۰ لاکھ" as paisa. Null when it isn't an amount. */
export function parseMoney(text: string): number | null {
  const m = /^(?:rs\.?|pkr|روپے)?\s*(\d+(?:\.\d+)?)\s*(\p{L}+)?\s*(?:روپے|rupees)?$/u.exec(latinDigits(text).trim().toLowerCase().replace(/[,،٬]/g, '').replace('٫', '.'))
  if (!m) return null
  const unit = !m[2] || m[2] === 'روپے' || m[2] === 'rupees' ? 1 : UNITS.find(([name]) => name.test(m[2]!))?.[1]
  if (!unit) return null
  const paisa = Math.round(Number(m[1]) * unit * 100)
  return Number.isSafeInteger(paisa) ? paisa : null
}
