// The opening on a visitor's first page: a house goes up brick by brick while the app and the 3D scene load.
// theme.js decides whether it plays, before anything is drawn. Then, in order:
//   play   the house is built in the middle of the screen
//   open   the page is ready: the words come in, and the house moves to where the 3D one will stand
//   done   the 3D house is there, and takes over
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
export const introPlaying = () => root.dataset.intro === 'play'

const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))

export async function playIntro() {
  const intro = document.getElementById('intro')
  if (!introPlaying() || !intro) return intro?.remove()
  // Anyone in a hurry can tap, scroll or press a key.
  const hurry = new Promise<void>((ok) => ['pointerdown', 'keydown', 'wheel'].forEach((e) => addEventListener(e, () => ok(), { once: true, passive: true })))
  const built = Promise.all(intro.getAnimations({ subtree: true }).filter((a) => a.effect?.getTiming().iterations === 1).map((a) => a.finished))
  await Promise.all([page.done, Promise.race([built, hurry])])
  root.dataset.intro = 'open'
  await Promise.all([Promise.race([scene.done, wait(15_000)]), wait(200)])
  root.dataset.intro = 'done'
  await wait(900)
  delete root.dataset.intro
  intro.remove()
}
