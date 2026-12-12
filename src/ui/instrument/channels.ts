import { extent, measure } from '../../simulation/waveform'
import type { SeriesSlot } from '../chart/LineChart'

// The channels of the simulation's instrument, as on an oscilloscope or a network analyser: each
// shows one signal in one quantity (volts, gain, phase) on a shared screen of divisions, with its own
// scale per division and the value at the screen's centre line. What a channel can show depends on
// the analysis; the channel itself is the same for all of them.

/** Divisions the screen is high, half above its centre line and half below. */
export const DIVISIONS = 8

/** Divisions the screen is wide, as on an oscilloscope's graticule. */
export const HORIZONTAL_DIVISIONS = 10

/** As many channels as the palette has hues that stay apart wherever lines cross. */
export const MAX_CHANNELS = 3

/** 1, 2 and 5 times each power of ten from `from` up to `to`, as an instrument's knobs step. */
export function steps125(from: number, to: number): number[] {
  const steps: number[] = []
  for (let exponent = Math.floor(Math.log10(from)); exponent <= Math.ceil(Math.log10(to)); exponent++) {
    for (const mantissa of [1, 2, 5]) {
      const step = Number((mantissa * 10 ** exponent).toPrecision(3))
      if (step >= from * (1 - 1e-9) && step <= to * (1 + 1e-9)) steps.push(step)
    }
  }
  return steps
}

export type QuantityId = 'volts' | 'gain' | 'phase'

/** What a channel shows a signal in, and the scales per division it can be set to. */
export interface Quantity {
  id: QuantityId
  label: string
  unit: string
  steps: number[]
}

export const QUANTITIES: Record<QuantityId, Quantity> = {
  volts: { id: 'volts', label: 'Voltage', unit: 'V', steps: steps125(1e-3, 20) },
  gain: { id: 'gain', label: 'Gain', unit: 'dB', steps: [1, 2, 3, 5, 10, 20, 50] },
  phase: { id: 'phase', label: 'Phase', unit: '°', steps: [5, 10, 15, 30, 45, 90] },
}

/**
 * Where a channel's signal comes from: a net, or the loop gain of a Bode plot. A math channel, made
 * from other channels, will be one more kind.
 */
export type ChannelSource = { kind: 'net'; net: string } | { kind: 'loop' }

export const sameSource = (a: ChannelSource, b: ChannelSource) => (a.kind === 'net' ? b.kind === 'net' && a.net === b.net : a.kind === b.kind)

/** How a source reads on a card and in a list, e.g. "VOUT" or "Loop gain". */
export const sourceLabel = (source: ChannelSource) => (source.kind === 'net' ? source.net : 'Loop gain')

/** A source as text, to stand for it in a select. */
export const sourceKey = (source: ChannelSource) => (source.kind === 'net' ? `net:${source.net}` : 'loop')

export type Coupling = 'dc' | 'ac'

export interface Channel {
  /** Keeps its colour while it exists; also what tells channels apart. */
  slot: SeriesSlot
  source: ChannelSource
  quantity: QuantityId
  /** Units of its quantity per division. */
  perDiv: number
  /** The value at the centre line of the screen. */
  offset: number
  /** AC takes the signal's average off, as a scope's coupling capacitor would; only for volts against time. */
  coupling: Coupling
  visible: boolean
  /** Fit its scale to its signal once there is one, e.g. for a channel made before anything ran. */
  fit?: boolean
}

/** The signal in divisions from the screen's centre, as the channel draws it; `shift` comes off first (AC coupling). */
export const toDivisions = (channel: Pick<Channel, 'perDiv' | 'offset'>, values: number[], shift = 0) =>
  values.map((v) => (v - shift - channel.offset) / channel.perDiv)

/** What AC coupling takes off a signal against `x`: its average, or nothing for DC. */
export const couplingShift = (coupling: Coupling, x: number[], values: number[]) => (coupling === 'ac' ? measure(x, values).average : 0)

/**
 * The finest step of `quantity` that fits the whole signal in six of the eight divisions, and an
 * offset that centres it, rounded to half a division so the grid lines stay on round values.
 */
export function autoScale(values: number[], quantity: QuantityId, shift = 0): { perDiv: number; offset: number } {
  const { steps } = QUANTITIES[quantity]
  const { min, max } = extent(values.map((v) => v - shift))
  if (!Number.isFinite(min)) return { perDiv: steps[Math.floor(steps.length / 2)], offset: 0 }
  const perDiv = steps.find((step) => (max - min) / step <= DIVISIONS - 2) ?? steps[steps.length - 1]
  const half = perDiv / 2
  const offset = Math.round((max + min) / 2 / half) * half
  return { perDiv, offset: Object.is(offset, -0) ? 0 : offset }
}

/**
 * The channel switched to `coupling`, its offset moved by the average that comes off or back on, so
 * the signal stays where it was on the screen.
 */
export function withCoupling(channel: Channel, coupling: Coupling, x: number[], values: number[] | undefined): Channel {
  if (coupling === channel.coupling || !values) return { ...channel, coupling }
  const average = measure(x, values).average
  return { ...channel, coupling, offset: channel.offset + (coupling === 'ac' ? -average : average) }
}

/** The first colour no channel has; undefined when every colour is taken. */
export const freeSlot = (channels: Channel[]): SeriesSlot | undefined => ([1, 2, 3] as const).find((s) => !channels.some((c) => c.slot === s))

/** A new channel on `source`, in the first free colour, to be fitted to its signal; undefined when no colour is free. */
export function newChannel(channels: Channel[], source: ChannelSource, quantity: QuantityId): Channel | undefined {
  const slot = freeSlot(channels)
  if (slot === undefined) return undefined
  return { slot, source, quantity, ...autoScale([], quantity), coupling: 'dc', visible: true, fit: true }
}

/** The source a new channel shows: the first no channel shows yet, else the first. */
export const nextSource = (sources: ChannelSource[], channels: Channel[]) =>
  sources.find((source) => !channels.some((c) => sameSource(c.source, source))) ?? sources[0]

/**
 * The value each grid line is at, when every channel drawn shows one quantity on one scale and
 * offset, DC coupled; otherwise the grid lines only count divisions and each channel reads by its own.
 */
export function sharedScale(channels: Channel[]): { quantity: QuantityId; perDiv: number; offset: number } | undefined {
  const [first, ...rest] = channels
  if (!first || first.coupling !== 'dc') return undefined
  const same = rest.every((c) => c.coupling === 'dc' && c.quantity === first.quantity && c.perDiv === first.perDiv && c.offset === first.offset)
  return same ? { quantity: first.quantity, perDiv: first.perDiv, offset: first.offset } : undefined
}

const PREFIXES: Record<string, number> = { p: 1e-12, n: 1e-9, u: 1e-6, µ: 1e-6, m: 1e-3, '': 1, k: 1e3, M: 1e6, G: 1e9 }

/**
 * A value typed by hand in `unit`, e.g. "-1.5", "200m", "-50 mV", "20 µs", "-3 dB"; undefined when
 * it is not one. dB and ° take no prefix.
 */
export function parseQuantity(text: string, unit: string): number | undefined {
  const escaped = unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const prefixed = unit !== 'dB' && unit !== '°'
  const match = text.trim().match(new RegExp(`^([+-]?)\\s*(\\d+(?:\\.\\d*)?|\\.\\d+)(?:e([+-]?\\d+))?\\s*(${prefixed ? '[pnuµmkMG]?' : ''})\\s*(?:${escaped})?$`))
  if (!match) return undefined
  const value = Number(match[2]) * 10 ** Number(match[3] ?? 0) * PREFIXES[match[4] ?? '']
  return match[1] === '-' ? -value : value
}
