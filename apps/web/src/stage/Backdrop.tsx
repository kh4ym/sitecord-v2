import { whenSceneReady } from '../lib/intro.ts'
import { Picture } from './Picture.tsx'
import { usePower } from './power.ts'
import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react'

// The words come first: the 3D scene starts loading once the page has settled.
const settled = new Promise<void>((ok) => ('requestIdleCallback' in window ? requestIdleCallback(() => ok(), { timeout: 1500 }) : setTimeout(ok, 300)))
const Stage = lazy(() => settled.then(() => import('./Stage.tsx')))
class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override render() {
    return this.state.failed ? <Picture /> : this.props.children
  }
}

/** Sits behind every page. Devices that can't draw 3D well get a picture instead. */
export function Backdrop() {
  const [ready, setReady] = useState(false)
  const power = usePower()
  useEffect(() => void whenSceneReady.then(() => setReady(true)), [])
  return (
    <div aria-hidden className={ready ? 'backdrop ready' : 'backdrop'}>
      {power === 'picture' ? (
        <Picture />
      ) : (
        <Quiet>
          <Suspense fallback={null}>
            <Stage />
          </Suspense>
        </Quiet>
      )}
    </div>
  )
}
