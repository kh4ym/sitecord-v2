export interface Location {
  lat: number
  lng: number
}

/** Finds the coordinates in a full Google Maps link, or in plain text like "31.47, 74.40". */
export function parseLocation(input: string): Location | null {
  let text = input.trim()
  try {
    text = decodeURIComponent(text)
  } catch {
    // Not an encoded link; use it as typed.
  }
  const n = '(-?\\d{1,3}(?:\\.\\d+)?)'
  const patterns = [
    `!3d${n}!4d${n}`, // the marked place
    `[?&](?:q|query|ll|destination)=(?:loc:)?${n},\\s*\\+?${n}`,
    `@${n},${n}`, // the centre of the map
    `^${n}\\s*[,\\s]\\s*${n}$`,
  ]
  for (const p of patterns) {
    const m = new RegExp(p).exec(text)
    if (!m) continue
    const [lat, lng] = [Number(m[1]), Number(m[2])]
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng }
  }
  return null
}
