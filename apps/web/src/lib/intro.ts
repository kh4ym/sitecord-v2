// The opening on a visitor's first page: the name zooms towards them while the app and the 3D scene load,
// then the page turns from the opposite theme into theirs. theme.js decides whether it plays, before anything is drawn.
const root = document.documentElement
const signal = () => {
  let ok!: () => void
  return { done: new Promise<void>((r) => (ok = r)), fire: () => ok() }
}
const page = signal()
const scene = signal()
export const pageReady = page.fire
/** Also called when there will be no 3D scene. */
export const sceneReady = scene.fire
export const whenSceneReady = scene.done
export const introPlaying = () => root.dataset.intro === 'play'

const SHORTEST = 1300
/** Past this, the words matter more than the 3D scene, which then fades in by itself. */
const LONGEST = 2200
/** Counted from when the page began loading, not from when this file arrived. */
const until = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms - performance.now()))

export async function playIntro() {
  const intro = document.getElementById('intro')
  if (!introPlaying() || !intro) return intro?.remove()
  // Anyone in a hurry can tap, scroll or press a key.
  const hurry = new Promise<void>((ok) => ['pointerdown', 'keydown', 'wheel'].forEach((e) => addEventListener(e, () => ok(), { once: true, passive: true })))
  await Promise.all([page.done, Promise.race([hurry, until(LONGEST), Promise.all([scene.done, until(SHORTEST)])])])
  root.dataset.intro = 'open'
  await new Promise((ok) => setTimeout(ok, 1800)) // the words have settled by then
  delete root.dataset.intro
  intro.remove()
}
