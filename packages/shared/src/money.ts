// Money is stored in whole paisa, and read the way people in Pakistan say it: lakh and crore.

const short = (n: number) => String(Number(n.toFixed(2)))

/** 1800000000 paisa -> "Rs 1.8 crore" */
export function formatMoney(paisa: number): string {
  const rupees = Math.round(paisa / 100)
  if (rupees >= 9_999_500) return `Rs ${short(rupees / 1e7)} crore`
  if (rupees >= 100_000) return `Rs ${short(rupees / 1e5)} lakh`
  return `Rs ${rupees.toLocaleString('en-IN')}`
}

/** Reads "1,80,00,000", "1.8 crore" or "80 lakh" as paisa. Null when it isn't an amount. */
export function parseMoney(text: string): number | null {
  const m = /^(?:rs\.?|pkr)?\s*(\d+(?:\.\d+)?)\s*(crores?|cr|lakhs?|lacs?)?$/.exec(text.trim().toLowerCase().replaceAll(',', ''))
  if (!m) return null
  const unit = !m[2] ? 1 : m[2].startsWith('c') ? 1e7 : 1e5
  const paisa = Math.round(Number(m[1]) * unit * 100)
  return Number.isSafeInteger(paisa) ? paisa : null
}
