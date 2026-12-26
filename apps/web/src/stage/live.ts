// Values shared by everything inside the 3D world, updated once per frame by the director.
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8
let calm = memory <= 2 || sessionStorage.getItem('calm') === '1'
if (calm) document.documentElement.dataset.calm = ''

export const live = {
  still: reduced.matches || calm,
  /** 0 in the light theme, 1 in the dark one, easing between. */
  dark: 0,
  /** How far the "open" scene has taken over, 0 to 1. */
  openness: 0,
  radius: { house: 12 },
  height: { house: 9 },
}
reduced.addEventListener('change', (e) => (live.still = e.matches || calm))

/** For devices too slow for a moving scene: it stands still and is only redrawn when something changes. Lasts until the app is closed. */
export function beCalm() {
  calm = live.still = true
  document.documentElement.dataset.calm = ''
  sessionStorage.setItem('calm', '1')
}

/** Eases towards a target at the same speed on any screen. Jumps when motion is reduced. */
export const damp = (from: number, to: number, speed: number, dt: number) => (live.still ? to : from + (to - from) * (1 - Math.exp(-speed * Math.min(dt, 0.1))))
