// Values shared by everything inside the 3D world, updated once per frame by the director.
export const live = {
  still: matchMedia('(prefers-reduced-motion: reduce)').matches,
  /** 0 in the light theme, 1 in the dark one, easing between. */
  dark: 0,
  /** How far the "open" scene has taken over, 0 to 1. */
  openness: 0,
  radius: { house: 12 },
  height: { house: 9 },
}
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => (live.still = e.matches))

/** Eases towards a target at the same speed on any screen. Jumps when motion is reduced. */
export const damp = (from: number, to: number, speed: number, dt: number) => (live.still ? to : from + (to - from) * (1 - Math.exp(-speed * Math.min(dt, 0.1))))
