import { sceneReady, whenSceneReady } from '../lib/intro.ts'
import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react'

// The words come first: the 3D scene starts loading once the page has settled.
const settled = new Promise<void>((ok) => ('requestIdleCallback' in window ? requestIdleCallback(() => ok(), { timeout: 1500 }) : setTimeout(ok, 300)))
const Stage = lazy(() => settled.then(() => import('./Stage.tsx')))
const supported = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch {
    return false
  }
})()
if (!supported) sceneReady()

class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override componentDidCatch() {
    sceneReady()
  }
  override render() {
    return this.state.failed ? null : this.props.children
  }
}

/** Sits behind every page. Without 3D support a soft gradient stands in. */
export function Backdrop() {
  const [ready, setReady] = useState(false)
  useEffect(() => void whenSceneReady.then(() => setReady(true)), [])
  return (
    <div aria-hidden className={ready ? 'backdrop ready' : 'backdrop'}>
      {supported && (
        <Quiet>
          <Suspense fallback={null}>
            <Stage />
          </Suspense>
        </Quiet>
      )}
    </div>
  )
}
