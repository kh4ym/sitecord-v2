// Values shared by everything inside the 3D world, updated once per frame by the director.
import { getPower, setPower } from './power.ts'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const calm = () => getPower() !== 'moving'

export const live = {
  still: reduced.matches || calm(),
  /** Something that casts a shadow has moved since the last picture. */
  moved: true,
  /** 0 in the light theme, 1 in the dark one, easing between. */
  dark: 0,
  /** How far the "open" scene has taken over, 0 to 1. */
  openness: 0,
  radius: { house: 12 },
  height: { house: 9 },
}
reduced.addEventListener('change', (e) => (live.still = e.matches || calm()))

/** For devices too slow for a moving scene: it stands still and is only redrawn when something changes, or becomes a picture. */
export function slowDown(to: 'still' | 'picture') {
  live.still = true
  setPower(to)
}

/** Eases towards a target at the same speed on any screen. Jumps when motion is reduced. */
export const damp = (from: number, to: number, speed: number, dt: number) => (live.still ? to : from + (to - from) * (1 - Math.exp(-speed * Math.min(dt, 0.1))))
