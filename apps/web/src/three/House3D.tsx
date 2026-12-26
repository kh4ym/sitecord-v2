import { Component, Suspense, lazy, type ReactNode } from 'react'
import type { HouseShape } from './model.ts'

const HouseCanvas = lazy(() => import('./HouseCanvas.tsx'))

const supported = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch {
    return false
  }
})()

class Fallback extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function Drawing({ floors, label }: { floors: number; label: string }) {
  const h = 26
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={label} className="size-full p-8">
      <g fill="#fff" stroke="#2447f5" strokeWidth="2">
        {Array.from({ length: floors }, (_, f) => (
          <g key={f}>
            <rect x="50" y={170 - (f + 1) * h} width="100" height={h} />
            {[62, 92, 122].map((x) => (
              <rect key={x} x={x} y={170 - (f + 1) * h + 7} width="16" height="12" />
            ))}
          </g>
        ))}
        <path d="M30 170h140" />
      </g>
    </svg>
  )
}

/** The 3D house, or a simple drawing on devices that can't show 3D. */
export function House3D({ label, ...props }: HouseShape & { position: number; spin?: boolean; label: string }) {
  const drawing = <Drawing floors={props.floors} label={label} />
  if (!supported) return drawing
  return (
    <Fallback fallback={drawing}>
      <div role="img" aria-label={label} className="size-full">
        <Suspense fallback={null}>
          <HouseCanvas {...props} />
        </Suspense>
      </div>
    </Fallback>
  )
}
