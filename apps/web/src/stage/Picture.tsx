// Pictures of the 3D scenes, for devices that would struggle to draw them live.
import { useEffect } from 'react'
import { sceneReady } from '../lib/intro.ts'
import { useTheme } from '../lib/theme.ts'
import { SCENES, useStage, type Scene } from './store.ts'

const files = import.meta.glob<string>('./pictures/*.webp', { eager: true, import: 'default', query: '?url' })
const SHOWS: Record<Scene, string> = { house: 'house', open: 'open', money: 'materials', alerts: 'phone', people: 'hats', close: 'house' }

export function Picture() {
  const scene = useStage((s) => SCENES[Math.round(s.at)]!)
  const lifted = useStage((s) => s.lifted)
  const src = files[`./pictures/${scene === 'open' && !lifted ? 'house' : SHOWS[scene]}-${useTheme()}.webp`]
  useEffect(sceneReady, [])
  return <img key={src} src={src} alt="" />
}
