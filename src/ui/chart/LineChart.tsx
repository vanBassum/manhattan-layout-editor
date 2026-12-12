import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { extent } from '../../simulation/waveform'
import { formatQuantity, formatTick, unitFor } from '../quantity'
import { logTicks, nearestIndex, niceTicks, panned, steppedTicks, visibleSlice, zoomed, type Range } from './axis'

// A line chart of a few series against one shared x, e.g. voltages against time. Scrolling zooms
// the x-axis around the pointer, dragging pans, a double click shows everything again; the y-axis
// fits what is in view. A crosshair reads every series, and optional cursors A and B are placed by
// clicking.

/**
 * A categorical colour slot. Lines on one axis can cross anywhere, and only the palette's first
 * three hues stay distinguishable from every other, so a chart shows at most three series.
 */
export type SeriesSlot = 1 | 2 | 3

export interface ChartSeries {
  /** As shown in the legend and tooltip, e.g. "V(VOUT)". */
  name: string
  /** One value per x. */
  values: number[]
  /** A series keeps its slot while it is shown, so its colour never changes under the reader. */
  slot: SeriesSlot
  /** What the tooltip reads, one per x, when `values` are drawn scaled, e.g. volts of a wave drawn in divisions. */
  readout?: number[]
  /** How its readout reads, when series on one chart are in different units; by default the chart's `formatValue`. */
  format?: (value: number) => string
}

/**
 * A run to compare with, drawn dashed in the colour of the series it compares with. It has x values
 * of its own, as another run sampled at other times or frequencies.
 */
export interface ReferenceSeries extends ChartSeries {
  /** Rising, as the chart's own x. */
  x: number[]
}

/** The colour of a marker or arrow: phase margin (orange) or gain margin (aqua), apart from the series' blue. */
export type Tone = 'pm' | 'gm'

/** About the width of a character of an 11 px bold label, to size its box without measuring it. */
const LABEL_CHAR_PX = 7

export interface Cursors {
  a?: number
  b?: number
}

interface LineChartProps {
  /** Rising. */
  x: number[]
  /** Unit of x without prefix, e.g. "s"; the axis picks the prefix. */
  xUnit: string
  /** Symbol of x in the axis title, e.g. "t". */
  xLabel: string
  yUnit: string
  series: ChartSeries[]
  /** Runs to compare with, drawn dashed; the x-axis spans them too. */
  references?: ReferenceSeries[]
  /** x on a logarithmic scale, as frequencies on a Bode plot; every x must be above 0. */
  logX?: boolean
  /** How a value reads in the tooltip; by default with the prefix that fits, e.g. "3.84 mV". */
  formatValue?: (value: number) => string
  /**
   * The steps the y-axis may take, rising, e.g. 3 and 6 dB: the axis then runs from tick to tick
   * in the finest that fits. Without them it picks 1, 2 or 5 times a power of ten and pads the data.
   */
  yTickSteps?: number[]
  /** Dashed horizontal lines at these values, e.g. 0 dB. */
  guides?: number[]
  /** Dashed vertical lines at these x, e.g. where a Bode plot crosses 0 dB, each with an optional label and colour. */
  markers?: { x: number; label?: string; tone?: Tone }[]
  /** Arrows up or down at `x`, from `from` to `to` in y, with a label beside them, e.g. a phase margin. */
  arrows?: { x: number; from: number; to: number; label: string; tone: Tone }[]
  /**
   * A y-axis that stays put, as an oscilloscope's screen: from `min` to `max` with a grid line every
   * `step`, each labelled by `label`. Without it the y-axis fits what is in view.
   */
  yFixed?: { min: number; max: number; step: number; label: (value: number) => string }
  /** Small arrows on the left edge at these y, each in its series' colour, e.g. where a scope channel has 0 V; one beyond the axis sits at its edge. */
  levels?: { y: number; slot: SeriesSlot }[]
  /** Given, clicking places cursor A and Shift+click cursor B. */
  cursors?: { values: Cursors; onChange: (cursor: keyof Cursors, x: number) => void }
  height?: number
  /**
   * The x-range in view, along the axis (log10 of x on a logarithmic one), null for all of it; given
   * with `onViewChange`, the chart's zoom and pan are kept outside it, e.g. by a timebase control.
   */
  view?: Range | null
  onViewChange?: (view: Range | null) => void
  /** Grid lines across x at this many even divisions of the view, as an oscilloscope's graticule, instead of round values. */
  xDivisions?: number
  /** A legend under the chart; off where something else names the series, e.g. channel cards. */
  legend?: boolean
}

const MARGIN = { left: 52, right: 12, top: 10, bottom: 40 }
/** How far the pointer must move before a press is a drag (pan) and not a click. */
const DRAG_PX = 3
/** Zoom per pixel of wheel movement: about 1.2× per notch of a usual mouse wheel. */
const ZOOM_PER_WHEEL_PX = 0.002

/** The element's width in pixels, kept up to date as it resizes; 0 until it is measured. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}

/** Tick labels with as many decimals as the step needs, e.g. 2.02 for a step of 0.02. */
const tickLabel = (value: number, step: number) => value.toFixed(Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)))

export function LineChart({
  x,
  xUnit,
  xLabel,
  yUnit,
  series,
  references = [],
  logX = false,
  formatValue,
  yTickSteps,
  guides = [],
  markers = [],
  arrows = [],
  yFixed,
  levels = [],
  cursors,
  height = 300,
  view: controlledView,
  onViewChange,
  xDivisions,
  legend = true,
}: LineChartProps) {
  const { ref, width: measured } = useWidth()
  const svgRef = useRef<SVGSVGElement>(null)
  /** Where each x sits along the axis: log10 of it on a logarithmic one. Views, zoom and pan work in these. */
  const along = useMemo(() => (logX ? x.map(Math.log10) : x), [x, logX])
  const referenceAlong = useMemo(() => references.map((r) => (logX ? r.x.map(Math.log10) : r.x)), [references, logX])
  const full: Range = {
    min: Math.min(along[0], ...referenceAlong.map((a) => a[0])),
    max: Math.max(along[along.length - 1], ...referenceAlong.map((a) => a[a.length - 1])),
  }
  /** The x-range in view; null shows all of it. */
  const [ownView, setOwnView] = useState<Range | null>(null)
  const controlled = onViewChange !== undefined
  const view = controlled ? (controlledView ?? null) : ownView
  const setView = (next: Range | null) => (controlled ? onViewChange(next) : setOwnView(next))
  const [hovered, setHovered] = useState<number | null>(null)
  const drag = useRef<{ startX: number; startView: Range; moved: boolean } | null>(null)

  // New data starts zoomed out, unless the view is kept outside.
  useEffect(() => {
    if (!controlled) setOwnView(null)
  }, [x])

  // Drawn in real pixels, so text keeps its size however wide the pane is.
  const width = Math.max(measured, 280)
  const right = width - MARGIN.right
  const bottom = height - MARGIN.bottom
  const shown = view ?? full
  const { start, end } = visibleSlice(along, shown)
  const referenceSlices = referenceAlong.map((a) => visibleSlice(a, shown))
  // Guides stay in view: how far a curve is from 0 dB or -180° is what they are for.
  const { min: low, max: high } = extent([
    ...series.flatMap((s) => s.values.slice(start, end)),
    ...references.flatMap((r, k) => r.values.slice(referenceSlices[k].start, referenceSlices[k].end)),
    ...guides,
  ])
  const yTickCount = Math.max(3, Math.round(height / 40))
  // A flat series still needs a visible span.
  const pad = Math.max((high - low) * 0.08, Math.abs(high) * 1e-3, 1e-9)
  const padded: Range = { min: low - pad, max: high + pad }
  const yTicks = yFixed
    ? { ticks: Array.from({ length: Math.round((yFixed.max - yFixed.min) / yFixed.step) + 1 }, (_, k) => yFixed.min + k * yFixed.step), step: yFixed.step, range: { min: yFixed.min, max: yFixed.max } }
    : yTickSteps
      ? steppedTicks({ min: low, max: high }, yTickCount, yTickSteps)
      : { ...niceTicks(padded, yTickCount), range: padded }
  const yRange = yTicks.range
  const yTickText = (value: number) => (yFixed ? yFixed.label(value) : tickLabel(value, yTicks.step))
  const toX = (value: number) => MARGIN.left + ((value - shown.min) / (shown.max - shown.min)) * (right - MARGIN.left)
  const toY = (value: number) => bottom - ((value - yRange.min) / (yRange.max - yRange.min)) * (bottom - MARGIN.top)
  const xAt = (clientX: number) => {
    const box = svgRef.current!.getBoundingClientRect()
    return shown.min + ((clientX - box.left - MARGIN.left) / (right - MARGIN.left)) * (shown.max - shown.min)
  }

  // React's wheel listener is passive and cannot keep the page from scrolling, so this one is native.
  const zoomAt = useRef<(event: WheelEvent) => void>(() => {})
  zoomAt.current = (event) => {
    event.preventDefault()
    setView(zoomed(shown, full, Math.exp(event.deltaY * ZOOM_PER_WHEEL_PX), xAt(event.clientX)))
  }
  useEffect(() => {
    const svg = svgRef.current!
    const onWheel = (event: WheelEvent) => zoomAt.current(event)
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [])

  const pointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { startX: event.clientX, startView: shown, moved: false }
  }
  const pointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const pressed = drag.current
    if (pressed && Math.abs(event.clientX - pressed.startX) > DRAG_PX) {
      pressed.moved = true
      const perPixel = (pressed.startView.max - pressed.startView.min) / (right - MARGIN.left)
      setView(panned(pressed.startView, full, -(event.clientX - pressed.startX) * perPixel))
      setHovered(null)
      return
    }
    const value = xAt(event.clientX)
    setHovered(value < shown.min || value > shown.max ? null : nearestIndex(along, value))
  }
  const pointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    const pressed = drag.current
    drag.current = null
    if (!pressed || pressed.moved || !cursors) return
    const value = xAt(event.clientX)
    if (value >= shown.min && value <= shown.max) cursors.onChange(event.shiftKey ? 'b' : 'a', x[nearestIndex(along, value)])
  }

  const linearTicks =
    xDivisions && !logX
      ? {
          ticks: Array.from({ length: xDivisions + 1 }, (_, k) => shown.min + ((shown.max - shown.min) * k) / xDivisions),
          step: (shown.max - shown.min) / xDivisions,
        }
      : niceTicks(shown, Math.max(4, Math.round(width / 80)))
  const xUnitPrefix = unitFor(Math.max(Math.abs(shown.min), Math.abs(shown.max)))
  // A logarithmic axis labels each tick with its own prefix, "100", "1k", "10k"; a linear one shares the prefix in its title.
  const xTicks = logX
    ? logTicks(shown).map((at) => ({ at, label: formatTick(10 ** at) }))
    : linearTicks.ticks.map((at) => ({ at, label: tickLabel(at / xUnitPrefix.scale, linearTicks.step / xUnitPrefix.scale) }))
  const xTitle = logX ? `${xLabel} (${xUnit})` : `${xLabel} (${xUnitPrefix.prefix}${xUnit})`
  const valueText = formatValue ?? ((value: number) => formatQuantity(value, yUnit))
  const hoveredX = hovered === null ? 0 : toX(along[hovered])
  // Each reference read where the crosshair is, if its run reaches there.
  const referenceAt = (k: number): number | undefined => {
    if (hovered === null) return undefined
    const a = referenceAlong[k]
    const at = along[hovered]
    return at < a[0] || at > a[a.length - 1] ? undefined : nearestIndex(a, at)
  }
  // The tooltip sits beside the crosshair, on the side with room.
  const tooltipSide = hoveredX < width / 2 ? { left: hoveredX + 10 } : { right: width - hoveredX + 10 }
  const clipId = useRef(`chart-clip-${Math.random().toString(36).slice(2)}`).current

  return (
    <div className="chart">
      <div className="chart-frame" ref={ref}>
        <svg
          ref={svgRef}
          width={width}
          height={height}
          role="img"
          aria-label={`${series.map((s) => s.name).join(', ')} against ${xLabel}`}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerLeave={() => setHovered(null)}
          onDoubleClick={() => setView(null)}
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={MARGIN.left} y={MARGIN.top} width={right - MARGIN.left} height={bottom - MARGIN.top} />
            </clipPath>
          </defs>
          {yTicks.ticks.map((value) => (
            <g key={`y${value}`}>
              <line className="chart-grid" x1={MARGIN.left} x2={right} y1={toY(value)} y2={toY(value)} />
              <text className="chart-tick" x={MARGIN.left - 6} y={toY(value)} textAnchor="end" dominantBaseline="middle">
                {yTickText(value)}
              </text>
            </g>
          ))}
          {xTicks.map(({ at, label }) => (
            <g key={`x${at}`}>
              <line className="chart-grid" x1={toX(at)} x2={toX(at)} y1={MARGIN.top} y2={bottom} />
              <text className="chart-tick" x={toX(at)} y={bottom + 16} textAnchor="middle">
                {label}
              </text>
            </g>
          ))}
          <rect className="chart-border" x={MARGIN.left} y={MARGIN.top} width={right - MARGIN.left} height={bottom - MARGIN.top} />
          <text className="chart-axis-title" x={14} y={(MARGIN.top + bottom) / 2} textAnchor="middle" dominantBaseline="middle">
            {yUnit}
          </text>
          <text className="chart-axis-title" x={(MARGIN.left + right) / 2} y={height - 4} textAnchor="middle">
            {xTitle}
          </text>
          {levels.map((level) => {
              // Off the screen, it waits at the edge it is beyond.
              const at = toY(Math.min(yRange.max, Math.max(yRange.min, level.y)))
              return (
                <polygon
                  key={`level${level.slot}`}
                  className={`chart-level series-${level.slot}`}
                  points={`${MARGIN.left},${at - 5} ${MARGIN.left + 7},${at} ${MARGIN.left},${at + 5}`}
                />
              )
            })}
          <g clipPath={`url(#${clipId})`}>
            {series.map((s) => (
              <path
                key={s.name}
                className={`chart-line series-${s.slot}`}
                d={s.values
                  .slice(start, end)
                  .map((value, k) => `${k ? 'L' : 'M'}${toX(along[start + k]).toFixed(1)} ${toY(value).toFixed(1)}`)
                  .join('')}
              />
            ))}
            {references.map((r, k) => (
              <path
                key={`reference ${r.name}`}
                className={`chart-line chart-reference series-${r.slot}`}
                d={r.values
                  .slice(referenceSlices[k].start, referenceSlices[k].end)
                  .map((value, i) => `${i ? 'L' : 'M'}${toX(referenceAlong[k][referenceSlices[k].start + i]).toFixed(1)} ${toY(value).toFixed(1)}`)
                  .join('')}
              />
            ))}
            {guides.map((value) => (
              <line key={`guide${value}`} className="chart-guide" x1={MARGIN.left} x2={right} y1={toY(value)} y2={toY(value)} />
            ))}
            {markers.map((marker, k) => {
              const at = toX(logX ? Math.log10(marker.x) : marker.x)
              return (
                <g key={`marker${k}`} className={marker.tone ? `tone-${marker.tone}` : undefined}>
                  <line className="chart-guide chart-marker" x1={at} x2={at} y1={MARGIN.top} y2={bottom} />
                  {marker.label && (
                    <text className="chart-marker-label" x={at + 4} y={MARGIN.top + 12}>
                      {marker.label}
                    </text>
                  )}
                </g>
              )
            })}
            {arrows.map((arrow, k) => {
              const at = toX(logX ? Math.log10(arrow.x) : arrow.x)
              const [y1, y2] = [toY(arrow.from), toY(arrow.to)]
              const head = y2 > y1 ? -6 : 6
              const width = arrow.label.length * LABEL_CHAR_PX + 12
              // The label sits beside the middle of the arrow, on the side with room.
              const left = at + 8 + width > right ? at - 8 - width : at + 8
              const middle = (y1 + y2) / 2
              return (
                <g key={`arrow${k}`} className={`chart-arrow tone-${arrow.tone}`}>
                  <line x1={at} x2={at} y1={y1} y2={y2} />
                  <polyline points={`${at - 4},${y2 + head} ${at},${y2} ${at + 4},${y2 + head}`} />
                  <polyline points={`${at - 4},${y1 - head} ${at},${y1} ${at + 4},${y1 - head}`} />
                  <rect x={left} y={middle - 11} width={width} height={22} rx={4} />
                  <text x={left + width / 2} y={middle} textAnchor="middle" dominantBaseline="central">
                    {arrow.label}
                  </text>
                </g>
              )
            })}
            {cursors &&
              (['a', 'b'] as const).map((cursor) => {
                const value = cursors.values[cursor]
                if (value === undefined) return null
                const at = toX(logX ? Math.log10(value) : value)
                return (
                  <g key={cursor}>
                    <line className="chart-cursor" x1={at} x2={at} y1={MARGIN.top} y2={bottom} />
                    <text className="chart-cursor-label" x={at + 4} y={MARGIN.top + 12}>
                      {cursor.toUpperCase()}
                    </text>
                  </g>
                )
              })}
            {hovered !== null && (
              <g>
                <line className="chart-crosshair" x1={hoveredX} x2={hoveredX} y1={MARGIN.top} y2={bottom} />
                {series.map((s) => (
                  <circle key={s.name} className={`chart-dot series-${s.slot}`} cx={hoveredX} cy={toY(s.values[hovered])} r={4} />
                ))}
              </g>
            )}
          </g>
        </svg>
        {hovered !== null && (
          <div className="chart-tooltip" style={tooltipSide}>
            <div className="chart-tooltip-title">
              {xLabel} = {formatQuantity(x[hovered], xUnit)}
            </div>
            {series.map((s) => (
              <div key={s.name}>
                <span className={`dot-key series-${s.slot}`} aria-hidden="true" />
                {s.name} = <strong>{(s.format ?? valueText)((s.readout ?? s.values)[hovered])}</strong>
              </div>
            ))}
            {references.map((r, k) => {
              const at = referenceAt(k)
              return (
                at !== undefined && (
                  <div key={`reference ${r.name}`}>
                    <span className={`line-key reference series-${r.slot}`} aria-hidden="true" />
                    {r.name} = <strong>{(r.format ?? valueText)((r.readout ?? r.values)[at])}</strong>
                  </div>
                )
              )
            })}
          </div>
        )}
        {view && (
          <button className="chart-reset" onClick={() => setView(null)} title="Show everything (or double-click the chart)">
            Reset zoom
          </button>
        )}
      </div>
      {legend && <ul className="chart-legend">
        {series.map((s) => (
          <li key={s.name}>
            <span className={`line-key series-${s.slot}`} aria-hidden="true" />
            {s.name}
          </li>
        ))}
        {references.map((r) => (
          <li key={`reference ${r.name}`}>
            <span className={`line-key reference series-${r.slot}`} aria-hidden="true" />
            {r.name}
          </li>
        ))}
      </ul>}
    </div>
  )
}
