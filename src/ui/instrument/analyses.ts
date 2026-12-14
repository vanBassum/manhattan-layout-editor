import { formatQuantity } from '../quantity'
import type { FrequencyResponse, LoopGain, Transient } from '../../simulation/spiceNetlist'
import { measure, measureBode, stabilityMargins } from '../../simulation/waveform'
import type { Tone } from '../chart/LineChart'
import { autoScale, couplingShift, newChannel, QUANTITIES, sameSource, type Channel, type ChannelSource, type QuantityId } from './channels'

// Each analysis as an instrument shows it. A graph-like analysis has a horizontal axis and channels
// that show its signals in its quantities, with the same controls for all: a transient reads like an
// oscilloscope, a Bode plot like a network analyser. An analysis read as numbers, the operating point,
// is a meter. A new analysis (DC sweep, FFT) is one more entry here, with its own axis, quantities and
// measurements; the instrument's controls stay as they are.

export type AnalysisId = 'operating point' | 'transient' | 'bode plot' | 'amplifier test'

/** A Bode plot's two sweeps: the response to the input source, and the loop gain where the loop is broken. */
export interface BodeOutcome {
  response?: FrequencyResponse
  loop?: LoopGain
}

/** A signal a run has: where it comes from and its values in each quantity it has, one per x. */
export interface Signal {
  source: ChannelSource
  values: Partial<Record<QuantityId, number[]>>
}

/** What a run puts on the instrument's screen: its signals against one x. */
export interface Screen {
  x: number[]
  signals: Signal[]
}

/** An automatic measurement of a channel, e.g. its peak-to-peak voltage. */
export interface Reading {
  label: string
  text: string
  /** A margin's colour, where it has one. */
  tone?: Tone
}

/** What the instrument draws on a channel's signal, in its quantity: lines across, lines up at x, and arrows. */
export interface Annotations {
  guides: number[]
  markers: { x: number; label?: string; tone?: Tone }[]
  arrows: { x: number; from: number; to: number; label: string; tone: Tone }[]
}

export interface AnalysisKind {
  id: AnalysisId
  label: string
  /** The horizontal axis, e.g. time; none for an analysis read as numbers, which shows on a meter. */
  axis?: { label: string; unit: string; log: boolean }
  /** What its channels can show. */
  quantities: QuantityId[]
  /** Whether a channel can be AC coupled. */
  coupling: boolean
  /** The two channels a new screen starts with. */
  startChannels(sources: ChannelSource[], hints: StartHints): Channel[]
  /** A channel's automatic measurements. */
  readings(signal: Signal, quantity: QuantityId, x: number[]): Reading[]
  /** What is drawn on a channel's signal, e.g. a loop gain's margins. */
  annotations(signal: Signal, quantity: QuantityId, x: number[]): Annotations
}

/** What a new screen's channels start on: the input source's net and the likely output. */
export interface StartHints {
  input?: string
  output?: string
}

const NONE: Annotations = { guides: [], markers: [], arrows: [] }

const net = (name: string | undefined): ChannelSource[] => (name ? [{ kind: 'net', net: name }] : [])

/** Channels on the first of `wanted` that `sources` has, then the next; each a new colour. */
function channelsOn(sources: ChannelSource[], wanted: { source: ChannelSource; quantity: QuantityId }[]): Channel[] {
  const channels: Channel[] = []
  for (const { source, quantity } of wanted) {
    if (!sources.some((s) => sameSource(s, source))) continue
    if (channels.some((c) => sameSource(c.source, source) && c.quantity === quantity)) continue
    const channel = newChannel(channels, source, quantity)
    if (channel && channels.length < 2) channels.push(channel)
  }
  return channels
}

const hertzText = (value: number | undefined) => (value === undefined ? '–' : formatQuantity(value, 'Hz'))

export const ANALYSES: AnalysisKind[] = [
  {
    id: 'operating point',
    label: 'Operating point (DC)',
    quantities: [],
    coupling: false,
    startChannels: () => [],
    readings: () => [],
    annotations: () => NONE,
  },
  {
    id: 'transient',
    label: 'Transient',
    axis: { label: 't', unit: 's', log: false },
    quantities: ['volts'],
    coupling: true,
    startChannels: (sources, { input, output }) =>
      channelsOn(sources, [...net(input), ...net(output), ...sources].map((source) => ({ source, quantity: 'volts' as const }))),
    readings: (signal, quantity, x) => {
      const values = signal.values[quantity]
      if (!values) return []
      const m = measure(x, values)
      return [
        { label: 'pk-pk', text: formatQuantity(m.peakToPeak, 'V') },
        { label: 'avg', text: formatQuantity(m.average, 'V') },
        { label: 'max', text: formatQuantity(m.max, 'V') },
        { label: 'min', text: formatQuantity(m.min, 'V') },
      ]
    },
    annotations: () => NONE,
  },
  {
    id: 'bode plot',
    label: 'Bode plot (AC)',
    axis: { label: 'f', unit: 'Hz', log: true },
    quantities: ['gain', 'phase'],
    coupling: false,
    startChannels: (sources, { output }) => {
      // The loop gain first, where the loop is broken: a Bode plot is most often about stability.
      const first: ChannelSource[] = sources.some((s) => s.kind === 'loop') ? [{ kind: 'loop' }] : [...net(output), ...sources]
      const source = first.find((f) => sources.some((s) => sameSource(s, f)))
      return source ? channelsOn(sources, [{ source, quantity: 'gain' }, { source, quantity: 'phase' }]) : []
    },
    readings: (signal, quantity, x) => {
      const gain = signal.values.gain
      const phase = signal.values.phase
      if (!gain || !phase) return []
      if (signal.source.kind === 'loop') {
        const m = stabilityMargins(x, gain, phase)
        return quantity === 'gain'
          ? [
              { label: 'GM', text: m.gainMargin === undefined ? '–' : `${m.gainMargin.toFixed(1)} dB`, tone: 'gm' },
              { label: 'at', text: hertzText(m.phaseCrossoverHertz) },
            ]
          : [
              { label: 'PM', text: m.phaseMargin === undefined ? '–' : `${m.phaseMargin.toFixed(0)}°`, tone: 'pm' },
              { label: 'at', text: hertzText(m.unityHertz) },
            ]
      }
      const m = measureBode(x, gain)
      return quantity === 'gain'
        ? [
            { label: 'peak', text: `${m.peakDecibels.toFixed(2)} dB` },
            { label: 'at', text: formatQuantity(m.peakHertz, 'Hz') },
            { label: '−3 dB', text: `${hertzText(m.lowCutoffHertz)} … ${hertzText(m.highCutoffHertz)}` },
          ]
        : []
    },
    annotations: (signal, quantity, x) => {
      const gain = signal.values.gain
      const phase = signal.values.phase
      if (!gain || !phase) return NONE
      if (signal.source.kind === 'loop') {
        const { unityHertz: unity, phaseCrossoverHertz: crossover, phaseMargin, gainMargin } = stabilityMargins(x, gain, phase)
        const markers = [
          ...(unity === undefined ? [] : [{ x: unity, tone: 'pm' as const }]),
          ...(crossover === undefined ? [] : [{ x: crossover, tone: 'gm' as const }]),
        ]
        return quantity === 'gain'
          ? {
              guides: [0],
              markers,
              arrows: crossover === undefined ? [] : [{ x: crossover, from: -gainMargin!, to: 0, label: `GM ${gainMargin!.toFixed(0)} dB`, tone: 'gm' }],
            }
          : {
              guides: [-180],
              markers,
              arrows: unity === undefined ? [] : [{ x: unity, from: -180, to: phaseMargin! - 180, label: `PM ${phaseMargin!.toFixed(0)}°`, tone: 'pm' }],
            }
      }
      const m = measureBode(x, gain)
      const cutoffs = [m.lowCutoffHertz, m.highCutoffHertz].filter((f): f is number => f !== undefined)
      return quantity === 'gain' ? { guides: [], markers: cutoffs.map((f) => ({ x: f, label: '−3 dB' })), arrows: [] } : NONE
    },
  },
  {
    id: 'amplifier test',
    label: 'Amplifier test',
    quantities: [],
    coupling: false,
    startChannels: () => [],
    readings: () => [],
    annotations: () => NONE,
  },
]

export const analysisKind = (id: AnalysisId) => ANALYSES.find((a) => a.id === id)!

/** A transient on the screen: every net's volts against time. */
export const transientScreen = (trace: Transient): Screen => ({
  x: trace.time,
  signals: [...trace.volts].map(([name, volts]) => ({ source: { kind: 'net', net: name }, values: { volts } })),
})

/**
 * A Bode plot on the screen: each net's gain and phase against the input source, and the loop gain.
 * Both sweeps take the same frequencies; a loop gain swept at others is left out rather than misdrawn.
 */
export function bodeScreen(bode: BodeOutcome): Screen | undefined {
  const x = bode.response?.hertz ?? bode.loop?.hertz
  if (!x) return undefined
  const nets: Signal[] = bode.response
    ? [...bode.response.nets]
        .filter(([name]) => name !== bode.response!.inputNet)
        .map(([name, { decibels, degrees }]) => ({ source: { kind: 'net', net: name }, values: { gain: decibels, phase: degrees } }))
    : []
  const loop: Signal[] =
    bode.loop && bode.loop.hertz.length === x.length ? [{ source: { kind: 'loop' }, values: { gain: bode.loop.decibels, phase: bode.loop.degrees } }] : []
  return { x, signals: [...nets, ...loop] }
}

export const signalOf = (screen: Screen | undefined, source: ChannelSource) => screen?.signals.find((s) => sameSource(s.source, source))

/** The channel fitted to its signal on `screen`, if it waits for that and the screen has its signal. */
export function fitted(channel: Channel, screen: Screen | undefined): Channel {
  const values = channel.fit ? signalOf(screen, channel.source)?.values[channel.quantity] : undefined
  if (!values || !screen) return channel
  const { fit: _, ...rest } = channel
  return { ...rest, ...autoScale(values, channel.quantity, couplingShift(channel.coupling, screen.x, values)) }
}

/** The unit a channel's quantity reads in. */
export const unitOf = (quantity: QuantityId) => QUANTITIES[quantity].unit
