import { extent, measure } from '../simulation/waveform'
import type { SeriesSlot } from './chart/LineChart'

// The transient shown as on an oscilloscope: channels, each a net with its own volts per division,
// offset and coupling, drawn on one screen of divisions.

/** Divisions the screen is high, half above its centre and half below. */
export const DIVISIONS = 8

/** Volts per division a channel can be set to: 1, 2 and 5 times a power of ten, 1 mV to 20 V. */
export const VOLTS_PER_DIV = [1e-3, 2e-3, 5e-3, 1e-2, 2e-2, 5e-2, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20]

/** As many channels as the palette has hues that stay apart wherever lines cross. */
export const MAX_CHANNELS = 3

export type Coupling = 'dc' | 'ac'

export interface Channel {
  /** Keeps its colour while it exists; also what tells channels apart. */
  slot: SeriesSlot
  net: string
  voltsPerDiv: number
  /** The voltage at the centre line of the screen. */
  offset: number
  /** AC takes the wave's average off, as a scope's coupling capacitor would. */
  coupling: Coupling
  visible: boolean
}

/** What AC coupling takes off the wave: its average over the run, or nothing for DC. */
export const couplingShift = (coupling: Coupling, time: number[], volts: number[]) => (coupling === 'ac' ? measure(time, volts).average : 0)

/**
 * The channel switched to `coupling`, its offset moved by the average that comes off or back on, so
 * the wave stays where it was on the screen.
 */
export function withCoupling(channel: Channel, coupling: Coupling, time: number[], volts: number[] | undefined): Channel {
  if (coupling === channel.coupling || !volts) return { ...channel, coupling }
  const average = measure(time, volts).average
  return { ...channel, coupling, offset: channel.offset + (coupling === 'ac' ? -average : average) }
}

/** The wave in divisions from the screen's centre, as the channel draws it. */
export const toDivisions = (channel: Channel, volts: number[], shift: number) => volts.map((v) => (v - shift - channel.offset) / channel.voltsPerDiv)

/**
 * The finest volts per division that fits the whole wave in six of the eight divisions, and an offset
 * that centres it, rounded to half a division so the grid lines stay on round voltages.
 */
export function autoScale(time: number[], volts: number[], coupling: Coupling): { voltsPerDiv: number; offset: number } {
  const shift = couplingShift(coupling, time, volts)
  const { min, max } = extent(volts.map((v) => v - shift))
  const voltsPerDiv = VOLTS_PER_DIV.find((step) => (max - min) / step <= DIVISIONS - 2) ?? VOLTS_PER_DIV[VOLTS_PER_DIV.length - 1]
  const half = voltsPerDiv / 2
  const offset = Math.round((max + min) / 2 / half) * half
  return { voltsPerDiv, offset: Object.is(offset, -0) ? 0 : offset }
}

/** A channel on `net`, scaled to fit its wave, in the first colour no other channel has. */
export function newChannel(channels: Channel[], net: string, time: number[], volts: number[] | undefined): Channel | undefined {
  const slot = ([1, 2, 3] as const).find((s) => !channels.some((c) => c.slot === s))
  if (slot === undefined) return undefined
  const scale = volts ? autoScale(time, volts, 'dc') : { voltsPerDiv: 1, offset: 0 }
  return { slot, net, ...scale, coupling: 'dc', visible: true }
}

/** The channels a new transient starts with: the wave source's net and an output, each fitted to the screen. */
export function startChannels(nets: string[], first: string[], time: number[], waves: Map<string, number[]>): Channel[] {
  const channels: Channel[] = []
  for (const net of first.filter((n) => nets.includes(n))) {
    const channel = newChannel(channels, net, time, waves.get(net))
    if (channel) channels.push(channel)
  }
  return channels
}

/** The net a new channel shows: the first not on a channel yet, else the first. */
export const nextNet = (nets: string[], channels: Channel[]) => nets.find((net) => !channels.some((c) => c.net === net)) ?? nets[0]

/**
 * The voltage each grid line is at, when every channel drawn shares one scale and offset with DC
 * coupling; otherwise grid lines only count divisions and each channel reads by its own scale.
 */
export function sharedScale(channels: Channel[]): { voltsPerDiv: number; offset: number } | undefined {
  const [first, ...rest] = channels
  if (!first || first.coupling !== 'dc') return undefined
  return rest.every((c) => c.coupling === 'dc' && c.voltsPerDiv === first.voltsPerDiv && c.offset === first.offset)
    ? { voltsPerDiv: first.voltsPerDiv, offset: first.offset }
    : undefined
}

/** An offset typed by hand, e.g. "-1.5", "200m", "-50 mV"; undefined when it is not a voltage. */
export function parseVolts(text: string): number | undefined {
  const match = text.trim().match(/^([+-]?)\s*(\d+(?:\.\d*)?|\.\d+)\s*([pnuµmk]?)\s*V?$/)
  if (!match) return undefined
  const scale = { p: 1e-12, n: 1e-9, u: 1e-6, µ: 1e-6, m: 1e-3, k: 1e3, '': 1 }[match[3]]!
  return (match[1] === '-' ? -1 : 1) * Number(match[2]) * scale
}
