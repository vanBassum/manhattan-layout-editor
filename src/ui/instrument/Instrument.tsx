import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LineChart, type Cursors, type ReferenceSeries } from '../chart/LineChart'
import { nearestIndex, type Range } from '../chart/axis'
import { Icon } from '../icons'
import { TextField } from '../panels'
import { formatQuantity, formatTick } from '../quantity'
import { fitted, signalOf, type AnalysisKind, type Screen, type StartHints } from './analyses'
import {
  autoScale,
  couplingShift,
  DIVISIONS,
  HORIZONTAL_DIVISIONS,
  MAX_CHANNELS,
  newChannel,
  nextSource,
  parseQuantity,
  QUANTITIES,
  sameSource,
  sharedScale,
  sourceKey,
  sourceLabel,
  steps125,
  toDivisions,
  withCoupling,
  type Channel,
  type ChannelSource,
  type Coupling,
  type QuantityId,
} from './channels'

// The simulation's instrument, laid out as bench equipment is: the controls of the screen along its
// top (horizontal scale, fit, cursors), one large screen, and a card per channel along its bottom.
// Every graph-like analysis uses it; what it lets a channel show, and in which units, comes from the
// analysis (see analyses.ts).

/** What the instrument remembers of one analysis: its channels, the part of the run in view and its cursors. */
export interface InstrumentState {
  /** Missing until the analysis is first shown; it then starts with its two channels. */
  channels?: Channel[]
  /** The x-range in view, along the axis (log10 of frequencies); null for all of it. */
  view: Range | null
  cursorsOn: boolean
  cursors: Cursors
}

export const NEW_INSTRUMENT: InstrumentState = { view: null, cursorsOn: false, cursors: {} }

/** A value of `quantity` as a channel reads it, e.g. "1.25 V", "-3.01 dB", "-92.4°". */
export function quantityText(quantity: QuantityId, value: number): string {
  if (quantity === 'gain') return `${value.toFixed(2)} dB`
  if (quantity === 'phase') return `${value.toFixed(1)}°`
  return formatQuantity(value, QUANTITIES[quantity].unit)
}

/** A scale per division as a knob reads it, e.g. "200 mV/div", "10 dB/div". */
const perDivText = (quantity: QuantityId, step: number) =>
  `${quantity === 'volts' ? formatQuantity(step, 'V') : `${step} ${QUANTITIES[quantity].unit}`}/div`

interface InstrumentProps {
  kind: AnalysisKind
  /** The last run's signals; missing before anything ran. */
  screen?: Screen
  /**
   * A run to compare with, drawn dashed on the same channels. Its `output` stands in for this run's
   * `output` where its circuit has no net of that name, e.g. SPK against VOUT.
   */
  reference?: { label: string; screen: Screen; output?: string }
  /** This run's output net. */
  output?: string
  /** What the channels can show. */
  sources: ChannelSource[]
  hints: StartHints
  state: InstrumentState
  onChange: (state: InstrumentState) => void
  /** Controls at the toolbar's start, e.g. the analysis, and its end, e.g. Run. */
  leading: ReactNode
  trailing: ReactNode
  /** Said on the screen while it has nothing to show. */
  emptyText: string
}

export function Instrument({ kind, screen, reference, output, sources, hints, state, onChange, leading, trailing, emptyText }: InstrumentProps) {
  const axis = kind.axis!
  const channels = state.channels ?? []
  const change = (changes: Partial<InstrumentState>) => onChange({ ...state, ...changes })
  const setChannels = (next: Channel[]) => change({ channels: next })

  // A new screen starts with its two channels; a channel waiting for a signal is fitted to it once it has one.
  useEffect(() => {
    const start = state.channels ?? kind.startChannels(sources, hints)
    const next = start.map((c) => fitted(c, screen))
    if (state.channels === undefined || next.some((c, k) => c !== start[k])) change({ channels: next })
  }, [screen, state.channels, sources.length])

  const x = screen?.x
  const full: Range | undefined = x && { min: axis.log ? Math.log10(x[0]) : x[0], max: axis.log ? Math.log10(x[x.length - 1]) : x[x.length - 1] }
  const shown = state.view ?? full

  // Each channel drawn: shown, and on a signal this run has.
  const drawn = channels.flatMap((channel) => {
    const signal = channel.visible ? signalOf(screen, channel.source) : undefined
    const values = signal?.values[channel.quantity]
    return signal && values && x ? [{ channel, signal, values, shift: couplingShift(channel.coupling, x, values) }] : []
  })
  const nameOf = (channel: Channel) =>
    `CH${channel.slot} ${sourceLabel(channel.source)}${kind.quantities.length > 1 ? ` ${QUANTITIES[channel.quantity].label.toLowerCase()}` : ''}`
  const series = drawn.map(({ channel, values, shift }) => ({
    name: nameOf(channel),
    values: toDivisions(channel, values, shift),
    readout: values,
    slot: channel.slot,
    format: (value: number) => quantityText(channel.quantity, value),
  }))
  const references: ReferenceSeries[] = reference
    ? drawn.flatMap(({ channel }) => {
        const own = signalOf(reference.screen, channel.source)
        // The output compares with the reference's output, whatever that is called.
        const stand =
          !own && channel.source.kind === 'net' && channel.source.net === output && reference.output
            ? signalOf(reference.screen, { kind: 'net', net: reference.output })
            : undefined
        const values = (own ?? stand)?.values[channel.quantity]
        if (!values) return []
        const shift = couplingShift(channel.coupling, reference.screen.x, values)
        return [
          {
            name: `${nameOf(channel)} · ${reference.label}${stand ? ` (${reference.output})` : ''}`,
            x: reference.screen.x,
            values: toDivisions(channel, values, shift),
            readout: values,
            slot: channel.slot,
            format: (value: number) => quantityText(channel.quantity, value),
          },
        ]
      })
    : []
  // What the analysis draws on each signal, in divisions as the channel shows it.
  const annotations = drawn.map(({ channel, signal }) => ({ channel, ...kind.annotations(signal, channel.quantity, x!) }))
  const toDiv = (channel: Channel, value: number) => (value - channel.offset) / channel.perDiv
  const shared = sharedScale(drawn.map((d) => d.channel))
  const half = DIVISIONS / 2

  const fitAll = () =>
    change({
      view: null,
      channels: channels.map((channel) => {
        const values = signalOf(screen, channel.source)?.values[channel.quantity]
        return values && x ? { ...channel, ...autoScale(values, channel.quantity, couplingShift(channel.coupling, x, values)) } : channel
      }),
    })

  const { ref: screenRef, height } = useHeight()

  return (
    <div className="instrument">
      <div className="instrument-toolbar">
        {leading}
        {full && shown && (
          <>
            <span className="toolbar-separator" />
            {axis.log ? (
              <SpanControl full={full} shown={shown} onChange={(view) => change({ view })} />
            ) : (
              <TimebaseControl unit={axis.unit} full={full} shown={shown} onChange={(view) => change({ view })} />
            )}
            <span className="toolbar-separator" />
            <button className="toolbar-button" onClick={fitAll} title="Show the whole run and fit every channel to its signal">
              <Icon name="fit" />
              Fit
            </button>
            <button
              className={state.cursorsOn ? 'toolbar-button active' : 'toolbar-button'}
              aria-pressed={state.cursorsOn}
              onClick={() => change({ cursorsOn: !state.cursorsOn })}
              title="Cursors A and B: click the screen for A, Shift+click for B"
            >
              <Icon name="cursors" />
              Cursors
            </button>
          </>
        )}
        <span className="toolbar-spacer" />
        {trailing}
      </div>
      {state.cursorsOn && x && (
        <CursorReadout axis={axis} cursors={state.cursors} x={x} drawn={drawn.map((d) => ({ channel: d.channel, values: d.values, name: nameOf(d.channel) }))} />
      )}
      <div className="instrument-screen" ref={screenRef}>
        {x && series.length + references.length > 0 && height > 0 ? (
          <LineChart
            x={x}
            xUnit={axis.unit}
            xLabel={axis.label}
            logX={axis.log}
            yUnit={shared ? QUANTITIES[shared.quantity].unit : 'div'}
            yFixed={{
              min: -half,
              max: half,
              step: 1,
              label: (div) => (shared ? formatTick(shared.offset + div * shared.perDiv) : String(div)),
            }}
            xDivisions={HORIZONTAL_DIVISIONS}
            levels={drawn.map(({ channel }) => ({ y: -channel.offset / channel.perDiv, slot: channel.slot }))}
            series={series}
            references={references}
            guides={annotations.flatMap((a) => a.guides.map((g) => toDiv(a.channel, g)))}
            markers={annotations.flatMap((a) => a.markers)}
            arrows={annotations.flatMap((a) => a.arrows.map((arrow) => ({ ...arrow, from: toDiv(a.channel, arrow.from), to: toDiv(a.channel, arrow.to) })))}
            cursors={state.cursorsOn ? { values: state.cursors, onChange: (cursor, at) => change({ cursors: { ...state.cursors, [cursor]: at } }) } : undefined}
            view={state.view}
            onViewChange={(view) => change({ view })}
            height={height}
            legend={false}
          />
        ) : (
          <div className="instrument-empty">
            <p className="muted">{x ? 'No channel shows a signal of this run: switch one on or pick another source.' : emptyText}</p>
          </div>
        )}
      </div>
      <div className="channel-strip">
        {channels.map((channel) => {
          const signal = signalOf(screen, channel.source)
          return (
            <ChannelCard
              key={channel.slot}
              kind={kind}
              channel={channel}
              sources={sources}
              readings={signal && x ? kind.readings(signal, channel.quantity, x) : []}
              onChange={(changes) => {
                const values = signal?.values[channel.quantity]
                const next = changes.coupling && x ? withCoupling(channel, changes.coupling, x, values) : { ...channel, ...changes }
                setChannels(channels.map((c) => (c.slot === channel.slot ? fitted(next, screen) : c)))
              }}
              onRemove={() => setChannels(channels.filter((c) => c.slot !== channel.slot))}
            />
          )
        })}
        {channels.length < MAX_CHANNELS && sources.length > 0 && (
          <button
            className="channel-add"
            onClick={() => {
              const channel = newChannel(channels, nextSource(sources, channels), kind.quantities[0])
              if (channel) setChannels([...channels, fitted(channel, screen)].sort((a, b) => a.slot - b.slot))
            }}
          >
            <Icon name="plus" />
            Add channel
          </button>
        )}
      </div>
    </div>
  )
}

/** The element's height in pixels, kept up to date as it resizes; 0 until it is measured. */
function useHeight() {
  const ref = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setHeight(Math.floor(entry.contentRect.height)))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return { ref, height }
}

/** A select of `options`, with the current value added when it is not one of them, e.g. after zooming by scrolling. */
function StepSelect({ value, options, text, label, onChange }: { value: number; options: number[]; text: (value: number) => string; label: string; onChange: (value: number) => void }) {
  const near = options.find((o) => Math.abs(o - value) <= Math.abs(value) * 1e-6)
  const all = near === undefined ? [...options, value].sort((a, b) => a - b) : options
  return (
    <select aria-label={label} value={near ?? value} onChange={(e) => onChange(Number(e.target.value))}>
      {all.map((o) => (
        <option key={o} value={o}>
          {text(o)}
        </option>
      ))}
    </select>
  )
}

/** An oscilloscope's timebase: the time per division across the ten of the screen, keeping its left edge. */
function TimebaseControl({ unit, full, shown, onChange }: { unit: string; full: Range; shown: Range; onChange: (view: Range | null) => void }) {
  const span = full.max - full.min
  const perDiv = (shown.max - shown.min) / HORIZONTAL_DIVISIONS
  const options = steps125(span / HORIZONTAL_DIVISIONS / 1e4, span / HORIZONTAL_DIVISIONS).filter((s) => s > 0)
  const set = (step: number) => {
    const width = step * HORIZONTAL_DIVISIONS
    if (width >= span * (1 - 1e-9)) return onChange(null)
    const min = Math.min(Math.max(shown.min, full.min), full.max - width)
    onChange({ min, max: min + width })
  }
  return (
    <label className="toolbar-field">
      Timebase
      <StepSelect value={perDiv} options={options} label="Time per division" text={(s) => `${formatQuantity(s, unit)}/div`} onChange={set} />
    </label>
  )
}

/** A network analyser's span: the start and stop of the sweep in view, on 1-2-5 steps. */
function SpanControl({ full, shown, onChange }: { full: Range; shown: Range; onChange: (view: Range | null) => void }) {
  const options = steps125(10 ** full.min, 10 ** full.max)
  const set = (min: number, max: number) => {
    if (max <= min) return
    onChange(min <= full.min + 1e-9 && max >= full.max - 1e-9 ? null : { min, max })
  }
  return (
    <>
      <label className="toolbar-field">
        Start
        <StepSelect value={10 ** shown.min} options={options} label="Start frequency" text={(f) => formatQuantity(f, 'Hz')} onChange={(f) => set(Math.log10(f), shown.max)} />
      </label>
      <label className="toolbar-field">
        Stop
        <StepSelect value={10 ** shown.max} options={options} label="Stop frequency" text={(f) => formatQuantity(f, 'Hz')} onChange={(f) => set(shown.min, Math.log10(f))} />
      </label>
    </>
  )
}

/** Where cursors A and B are, how far apart, and every channel's reading at each, as a scope lists them. */
function CursorReadout({
  axis,
  cursors,
  x,
  drawn,
}: {
  axis: NonNullable<AnalysisKind['axis']>
  cursors: Cursors
  x: number[]
  drawn: { channel: Channel; values: number[]; name: string }[]
}) {
  const at = (value: number | undefined) => (value === undefined ? undefined : nearestIndex(x, value))
  const [a, b] = [at(cursors.a), at(cursors.b)]
  const xText = (value: number | undefined) => (value === undefined ? '–' : formatQuantity(value, axis.unit))
  const both = cursors.a !== undefined && cursors.b !== undefined
  const delta = both ? Math.abs(cursors.b! - cursors.a!) : undefined
  return (
    <div className="cursor-readout">
      <span>
        <b className="cursor-badge">A</b>
        {xText(cursors.a)}
      </span>
      <span>
        <b className="cursor-badge">B</b>
        {xText(cursors.b)}
      </span>
      {axis.log ? (
        <span>B/A = {both ? `${(cursors.b! / cursors.a!).toPrecision(3)}×` : '–'}</span>
      ) : (
        <>
          <span>Δ{axis.label} = {xText(delta)}</span>
          <span>1/Δ{axis.label} = {delta ? formatQuantity(1 / delta, 'Hz') : '–'}</span>
        </>
      )}
      {(a !== undefined || b !== undefined) &&
        drawn.map(({ channel, values, name }) => (
          <span key={channel.slot} className="cursor-channel">
            <span className={`line-key series-${channel.slot}`} aria-hidden="true" />
            {name}: {a === undefined ? '–' : quantityText(channel.quantity, values[a])} · {b === undefined ? '–' : quantityText(channel.quantity, values[b])}
            {a !== undefined && b !== undefined && <> · Δ {quantityText(channel.quantity, values[b] - values[a])}</>}
          </span>
        ))}
    </div>
  )
}

/** One channel: on or off, its source and quantity, its scale and offset, its coupling, and its automatic measurements. */
function ChannelCard({
  kind,
  channel,
  sources,
  readings,
  onChange,
  onRemove,
}: {
  kind: AnalysisKind
  channel: Channel
  sources: ChannelSource[]
  readings: ReturnType<AnalysisKind['readings']>
  onChange: (changes: Partial<Channel>) => void
  onRemove: () => void
}) {
  const name = `CH${channel.slot}`
  const quantity = QUANTITIES[channel.quantity]
  const missing = !sources.some((s) => sameSource(s, channel.source))
  const options = missing ? [channel.source, ...sources] : sources
  return (
    <div className={`channel-card series-${channel.slot}${channel.visible ? '' : ' off'}`}>
      <div className="channel-card-head">
        <label className="switch" title={channel.visible ? 'Hide this channel' : 'Show this channel'}>
          <input type="checkbox" checked={channel.visible} aria-label={`Show ${name}`} onChange={(e) => onChange({ visible: e.target.checked })} />
          <span />
        </label>
        <span className={`channel-badge series-${channel.slot}`}>{name}</span>
        <select
          className="channel-source"
          aria-label={`${name} source`}
          value={sourceKey(channel.source)}
          onChange={(e) => onChange({ source: options.find((s) => sourceKey(s) === e.target.value)! })}
        >
          {options.map((s) => (
            <option key={sourceKey(s)} value={sourceKey(s)}>
              {sourceLabel(s)}
              {missing && sameSource(s, channel.source) ? ' (not in this run)' : ''}
            </option>
          ))}
        </select>
        {kind.quantities.length > 1 && (
          <select aria-label={`${name} quantity`} value={channel.quantity} onChange={(e) => onChange({ quantity: e.target.value as QuantityId, fit: true })}>
            {kind.quantities.map((q) => (
              <option key={q} value={q}>
                {QUANTITIES[q].label}
              </option>
            ))}
          </select>
        )}
        <button className="icon-button" aria-label={`Fit ${name}`} title="Fit this channel to its signal" onClick={() => onChange({ fit: true })}>
          <Icon name="fit" />
        </button>
        <button className="icon-button" aria-label={`Remove ${name}`} title="Remove this channel" onClick={onRemove}>
          <Icon name="trash" />
        </button>
      </div>
      <div className="channel-card-fields">
        <label>
          <span>Scale</span>
          <StepSelect value={channel.perDiv} options={quantity.steps} label={`${name} scale`} text={(s) => perDivText(channel.quantity, s)} onChange={(perDiv) => onChange({ perDiv })} />
        </label>
        <label>
          <span>Offset</span>
          <TextField
            value={quantityText(channel.quantity, channel.offset)}
            label={`${name} offset`}
            placeholder={`0 ${quantity.unit}`}
            onCommit={(text) => {
              const value = parseQuantity(text, quantity.unit)
              if (value !== undefined) onChange({ offset: value })
            }}
          />
        </label>
        {kind.coupling && (
          <label>
            <span>Coupling</span>
            <select value={channel.coupling} aria-label={`${name} coupling`} onChange={(e) => onChange({ coupling: e.target.value as Coupling })}>
              <option value="dc">DC</option>
              <option value="ac">AC</option>
            </select>
          </label>
        )}
      </div>
      {readings.length > 0 && (
        <dl className="channel-readings">
          {readings.map((r) => (
            <div key={r.label} className={r.tone ? `tone-${r.tone}` : undefined}>
              <dt>{r.label}</dt>
              <dd>{r.text}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
