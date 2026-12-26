import { MAX_FLOORS, PLOT_LIMITS, PLOT_PRESETS, presetFor, type PlotPreset } from '@sitecord/shared'
import { useEffect, useState } from 'react'
import { setStage, type HouseShape } from '../stage/store.ts'
import { Choice, Slider } from './controls.tsx'

/** Chooses the plot and floors. The 3D house rebuilds to match shortly after each change. */
export function PlotPicker({ value, onChange }: { value: HouseShape; onChange: (v: HouseShape) => void }) {
  const preset = presetFor(value.widthFt, value.depthFt)
  const [custom, setCustom] = useState(!preset)
  const { widthFt, depthFt, floors } = value
  useEffect(() => {
    const t = setTimeout(() => setStage({ shape: { widthFt, depthFt, floors } }), 140)
    return () => clearTimeout(t)
  }, [widthFt, depthFt, floors])
  return (
    <div className="flex flex-col gap-5">
      <Choice<PlotPreset | 'CUSTOM'>
        label="Plot"
        value={custom ? 'CUSTOM' : preset}
        onChange={(v) => {
          setCustom(v === 'CUSTOM')
          if (v !== 'CUSTOM') onChange({ ...value, widthFt: PLOT_PRESETS[v].widthFt, depthFt: PLOT_PRESETS[v].depthFt })
        }}
        options={[...(Object.keys(PLOT_PRESETS) as PlotPreset[]).map((k) => ({ value: k, label: PLOT_PRESETS[k].label })), { value: 'CUSTOM' as const, label: 'Other' }]}
      />
      {custom && (
        <div className="grid gap-x-6 sm:grid-cols-2">
          <Slider label="Width" unit="ft" value={widthFt} min={PLOT_LIMITS.width[0]} max={PLOT_LIMITS.width[1]} onChange={(v) => onChange({ ...value, widthFt: v })} />
          <Slider label="Depth" unit="ft" value={depthFt} min={PLOT_LIMITS.depth[0]} max={PLOT_LIMITS.depth[1]} onChange={(v) => onChange({ ...value, depthFt: v })} />
        </div>
      )}
      <Choice label="Floors" value={floors} onChange={(v) => onChange({ ...value, floors: v })} options={Array.from({ length: MAX_FLOORS }, (_, i) => ({ value: i + 1, label: i + 1 }))} />
    </div>
  )
}
