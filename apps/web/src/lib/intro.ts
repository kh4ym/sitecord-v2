// The opening on a visitor's first page: the name shows while the app and the 3D scene load,
// then the page scrolls itself up into the website (see styles.css). theme.js decides whether it plays, before anything is drawn.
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
/** True for the whole first page after an opening, so the 3D house arrives with the words. */
export const hadIntro = root.dataset.intro === 'play'
export const introPlaying = () => root.dataset.intro === 'play'

/** How long the name stands still once it is fully there. */
const HOLD = 1000
const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))

export async function playIntro() {
  const intro = document.getElementById('intro')
  if (!introPlaying() || !intro) return intro?.remove()
  // Anyone in a hurry can tap, scroll or press a key.
  const hurry = new Promise<void>((ok) => ['pointerdown', 'keydown', 'wheel'].forEach((e) => addEventListener(e, () => ok(), { once: true, passive: true })))
  const held = Promise.all(intro.querySelector('.name')!.getAnimations({ subtree: true }).filter((a) => a.effect?.getTiming().iterations === 1).map((a) => a.finished)).then(() => wait(HOLD))
  await Promise.all([page.done, Promise.race([hurry, held])])
  root.dataset.intro = 'open'
  await wait(2600) // everything has settled by then
  root.dataset.intro = 'done'
  intro.remove()
}
