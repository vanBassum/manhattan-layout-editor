import { isGroundNet } from '../model/netlist'
import type { AmplifierProfile, AmplifierSetup, Netlist } from '../model/types'
import type { SpiceRun } from './spiceEngine'
import { bodeInput, readOperatingPoint, type OperatingPoint, type SpiceCircuit } from './spiceNetlist'
import {
  bandRms,
  corners,
  groupDelay,
  harmonics,
  interpolate,
  lastWindow,
  margins,
  spectrum,
  stepMetrics,
  thdOf,
  toneAmplitude,
  type Margins,
  type StepMetrics,
} from './signalMath'

// The amplifier test: the circuit measured as an amplifier, the way a test bench would, in a series of
// ngspice runs. Each measurement builds its own netlist from the circuit: the input source drives
// what the measurement needs, the other wave sources hold still, the supplies stay as they are.

/** Which measurements a profile runs. */
export type MeasurementId =
  | 'dc'
  | 'temperature'
  | 'response'
  | 'loop'
  | 'outputImpedance'
  | 'supplyRejection'
  | 'noise'
  | 'distortion'
  | 'power'
  | 'step'
  | 'distortionVsFrequency'
  | 'intermodulation'
  | 'twoTone'
  | 'clipping'
  | 'marginsVsCurrent'
  | 'capacitiveLoad'
  | 'sParameters'
  | 'noiseFigure'

export const MEASUREMENT_LABELS: Record<MeasurementId, string> = {
  dc: 'DC operating point',
  temperature: 'Temperature',
  response: 'Frequency response',
  loop: 'Loop gain',
  outputImpedance: 'Output impedance',
  supplyRejection: 'Supply rejection',
  noise: 'Noise',
  distortion: 'Distortion',
  power: 'Output power',
  step: 'Step response',
  distortionVsFrequency: 'Distortion against frequency',
  intermodulation: 'Intermodulation (CCIF)',
  twoTone: 'Two-tone intercept (IP3)',
  clipping: 'Clipping recovery',
  marginsVsCurrent: 'Margins against output current',
  capacitiveLoad: 'Capacitive load',
  sParameters: 'S-parameters',
  noiseFigure: 'Noise figure',
}

/** The measurements that break the loop: they run only when the simulation has a loop break. */
const NEEDS_LOOP: MeasurementId[] = ['loop', 'marginsVsCurrent', 'capacitiveLoad']

const COMMON: MeasurementId[] =['dc', 'temperature', 'response', 'loop', 'outputImpedance', 'supplyRejection', 'noise', 'distortion', 'power']

/** The measurements of each profile, in the order they run: later ones use what earlier ones found. */
export const PROFILE_MEASUREMENTS: Record<AmplifierProfile, MeasurementId[]> = {
  audio: [...COMMON, 'step', 'distortionVsFrequency', 'intermodulation', 'clipping', 'marginsVsCurrent', 'capacitiveLoad'],
  broadband: [...COMMON, 'step', 'intermodulation', 'twoTone', 'clipping', 'marginsVsCurrent', 'capacitiveLoad', 'sParameters', 'noiseFigure'],
  hf: ['dc', 'temperature', 'response', 'outputImpedance', 'supplyRejection', 'noise', 'power', 'twoTone', 'sParameters', 'noiseFigure'],
}

export const PROFILE_LABELS: Record<AmplifierProfile, string> = { audio: 'Audio', broadband: 'Broadband', hf: 'HF' }

/** The setup an amplifier test starts from: the load is a resistor called RL…, or else one from a net called OUT… to ground. */
export function defaultAmplifierSetup(netlist: Netlist): AmplifierSetup | undefined {
  const toGround = netlist.components.filter((c) => /^R/i.test(c.ref) && c.pins.length === 2 && c.pins.some((p) => isGroundNet(p.net)))
  const load = toGround.find((c) => /^RL/i.test(c.ref)) ?? toGround.find((c) => c.pins.some((p) => /out|spk/i.test(p.net)))
  const output = load?.pins.find((p) => !isGroundNet(p.net))?.net
  if (!load || !output) return undefined
  return { profile: 'audio', output, load: load.ref, watts: 1, hertz: 1000, ohms: 50 }
}

// ---------- The bench: the circuit's netlist, changed for each measurement ----------

interface Bench {
  /** The circuit's lines, one element per line. */
  lines: string[]
  circuit: SpiceCircuit
  input: { element: string; node: string; net: string }
  output: { node: string; net: string }
  load: { element: string; ohms: number; ref: string; line: string }
  supplies: { element: string; node: string; net: string; volts: number }[]
  setup: AmplifierSetup
}

const headOf = (line: string) => line.split(/\s+/)[0].toLowerCase()

/** The bench for `circuit`; throws when the setup does not fit it. */
export function amplifierBench(circuit: SpiceCircuit, setup: AmplifierSetup): Bench {
  const lines = circuit.lines.flatMap((line) => line.split('\n'))
  const source = bodeInput(circuit)
  if (!source) throw new Error('Give the input a square or sine source: the amplifier test drives the circuit through it')
  const node = circuit.nodes.get(setup.output)
  if (!node || node === '0') throw new Error(`The output net ${setup.output} is not in the circuit`)
  const element = /^r/i.test(setup.load) ? setup.load : `R${setup.load}`
  const line = lines.find((l) => headOf(l) === element.toLowerCase())
  if (!line) throw new Error(`The load ${setup.load} is not a resistor of the circuit`)
  const ohms = Number(line.split(/\s+/)[3])
  return {
    lines,
    circuit,
    input: { element: source.element, node: circuit.nodes.get(source.net)!, net: source.net },
    output: { node, net: setup.output },
    load: { element, ohms, ref: setup.load, line },
    supplies: circuit.sources.flatMap((s) => (s.shape === 'dc' ? [{ element: s.element, node: circuit.nodes.get(s.net)!, net: s.net, volts: s.volts }] : [])),
    setup,
  }
}

interface DeckOptions {
  /** The input source's value, e.g. "DC 0 AC 1"; default DC 0. */
  input?: string
  /** Lines that take the input source's place, e.g. two sources in series. */
  inputLines?: string[]
  /** The supply that gets an AC 1 V ripple on top of its DC. */
  supplyRipple?: string
  /** Drive the loop break with AC 1 V, for the loop gain. */
  loopDriven?: boolean
  /** Leave the load out, or replace it with these lines. */
  load?: 'remove' | string[]
  extra?: string[]
  options?: string
  analysis: string[]
}

function deck(b: Bench, o: DeckOptions): string {
  const waves = new Set(b.circuit.sources.filter((s) => s.shape !== 'dc').map((s) => s.element.toLowerCase()))
  const lines = b.lines.flatMap((line) => {
    const head = headOf(line)
    if (head === b.input.element.toLowerCase()) return o.inputLines ?? [`${b.input.element} ${b.input.node} 0 ${o.input ?? 'DC 0'}`]
    if (waves.has(head)) return [line.replace(/\sDC .*$/i, ' DC 0')]
    const supply = b.supplies.find((s) => s.element.toLowerCase() === head)
    if (supply && o.supplyRipple === supply.element) return [`${supply.element} ${supply.node} 0 DC ${supply.volts} AC 1`]
    const loop = b.circuit.loop
    if (loop && head === loop.element.toLowerCase() && o.loopDriven) return [`${loop.element} ${loop.y} ${loop.x} DC 0 AC 1`]
    if (head === b.load.element.toLowerCase() && o.load) return o.load === 'remove' ? [] : o.load
    return [line]
  })
  return [...lines, ...(o.extra ?? []), ...(o.options ? [`.options ${o.options}`] : []), ...o.analysis, '.end'].join('\n')
}

// ---------- Reading ngspice's answers ----------

type Complex = { real: number; img: number }

class Answer {
  private byName: Map<string, unknown[]>
  constructor(run: SpiceRun) {
    this.byName = new Map(run.vectors.map((v) => [v.name.toLowerCase(), v.values]))
  }
  has(name: string) {
    return this.byName.has(name.toLowerCase())
  }
  private values(name: string) {
    const values = this.byName.get(name.toLowerCase())
    if (!values) throw new Error(`ngspice gave no ${name}`)
    return values
  }
  real(name: string): number[] {
    return this.values(name).map((v) => (typeof v === 'number' ? v : (v as Complex).real))
  }
  complex(name: string): Complex[] {
    return this.values(name).map((v) => (typeof v === 'number' ? { real: v, img: 0 } : (v as Complex)))
  }
  /** A node's voltage; ground is 0. */
  node(node: string, length: number): number[] {
    return node === '0' ? new Array(length).fill(0) : this.real(`v(${node})`)
  }
}

const div = (a: Complex, b: Complex): Complex => {
  const d = b.real * b.real + b.img * b.img
  return { real: (a.real * b.real + a.img * b.img) / d, img: (a.img * b.real - a.real * b.img) / d }
}
const mul = (a: Complex, b: Complex): Complex => ({ real: a.real * b.real - a.img * b.img, img: a.real * b.img + a.img * b.real })
const sub = (a: Complex, b: Complex): Complex => ({ real: a.real - b.real, img: a.img - b.img })
const abs = (a: Complex) => Math.hypot(a.real, a.img)
const conj = (a: Complex): Complex => ({ real: a.real, img: -a.img })
const db = (value: number) => 20 * Math.log10(value)
const degreesOf = (values: Complex[]) => unwrap(values.map((v) => (Math.atan2(v.img, v.real) * 180) / Math.PI))
function unwrap(degrees: number[]): number[] {
  let turns = 0
  return degrees.map((value, k) => {
    if (k > 0) {
      const step = value - degrees[k - 1]
      if (step > 180) turns--
      else if (step < -180) turns++
    }
    return value + turns * 360
  })
}

// ---------- The report ----------

/** A curve against one x, e.g. a phase margin against output current. */
export interface Curve {
  x: number[]
  y: number[]
}

export interface AmplifierReport {
  setup: AmplifierSetup
  /** The load's resistance, in Ω. */
  loadOhms: number
  /** The output's peak at the test level, in volts. */
  testPeak: number
  /** The measurements that ran, in order. */
  measured: MeasurementId[]
  /** Why a measurement gave nothing, by measurement. */
  problems: Partial<Record<MeasurementId, string>>

  dc?: {
    point: OperatingPoint
    /** The output's DC voltage with the input at 0 V. */
    offset: number
    /** The supplies' power at rest, in W. */
    watts: number
    /**
     * The output stage's idle current: the mean current through its emitter resistors (`through`), the
     * smallest resistors of the circuit; without any, the largest current a transistor carries.
     */
    idle?: { through: string[]; amps: number }
    /** What each transistor dissipates at rest, in W. */
    dissipation: { ref: string; watts: number }[]
  }
  temperature?: {
    celsius: number[]
    offset: number[]
    idle: number[]
    /** Change of the output offset per °C around 25 °C, in V/°C. */
    offsetDrift: number
    /** Change of the idle current per °C around 25 °C, in A/°C. */
    idleDrift: number
  }
  response?: {
    hertz: number[]
    decibels: number[]
    degrees: number[]
    /** The gain at the test frequency, in V/V. */
    gain: number
    phase: number
    low?: number
    high?: number
    peaking: number
    /** At the test frequency, in seconds. */
    groupDelay?: number
    /** The input impedance against frequency, in Ω. */
    inputOhms: number[]
  }
  loop?: {
    hertz: number[]
    decibels: number[]
    degrees: number[]
    margins: Margins
    /** The loop gain at the test frequency, in dB. */
    atTest: number
    /** The open-loop gain at the test frequency, about the loop gain times the closed-loop gain, in dB. */
    openLoopAtTest: number
  }
  outputImpedance?: { hertz: number[]; ohms: number[]; atTest: number; dampingFactor: number }
  supplyRejection?: { hertz: number[]; supplies: { net: string; decibels: number[]; atTest: number }[] }
  noise?: {
    hertz: number[]
    /** Output noise density, in V/√Hz. */
    output: number[]
    /** Noise density at the input, in V/√Hz. */
    input: number[]
    /** Output noise from 20 Hz to 20 kHz, in V rms. */
    outputRms: number
    /** Input noise density at the test frequency, in V/√Hz. */
    inputAtTest: number
  }
  distortion?: {
    /** Peak amplitudes of the fundamental and harmonics 2 to 10, in V. */
    harmonics: number[]
    thd: number
    /** With the output noise from 20 Hz to 20 kHz, when it was measured. */
    thdPlusNoise?: number
    spectrum: Curve
    /** Signal to noise at the test level, in dB. */
    snr?: number
  }
  power?: {
    /** The output's power against its THD (fractions), one point per level tried. */
    watts: number[]
    thd: number[]
    /** Gain against output power, in dB, for compression. */
    gainDb: number[]
    /** At 1% THD: the output's power, peak volts, peak amps and efficiency. */
    clip?: { watts: number; peak: number; amps: number; efficiency: number; addedEfficiency: number }
    /** Where the gain has dropped 1 dB, in W of output. */
    compression?: number
    /** Dynamic range: 1% THD output against the noise, in dB. */
    dynamicRange?: number
    /** Each transistor's largest dissipation over the levels tried, in W. */
    dissipation: { ref: string; watts: number }[]
  }
  step?: {
    small: StepMetrics & { wave: Curve }
    smallFall: StepMetrics
    large: StepMetrics & { wave: Curve }
    largeFall: StepMetrics
    /** The highest frequency at which a full-power sine is not slew limited, in Hz. */
    fullPowerBandwidth?: number
  }
  distortionVsFrequency?: Curve
  intermodulation?: { fraction: number }
  twoTone?: { outputIp3Watts: number; toneWatts: number; im3Dbc: number }
  clipping?: { seconds: number }
  marginsVsCurrent?: { amps: number[]; phaseMargin: number[]; gainMargin: number[] }
  capacitiveLoad?: { farads: number[]; phaseMargin: number[]; largest?: number }
  sParameters?: {
    hertz: number[]
    s11: number[]
    s21: number[]
    s12: number[]
    s22: number[]
    /** Rollet's K and µ. */
    k: number[]
    mu: number[]
    atTest: { s11: number; s21: number; s12: number; s22: number; k: number; mu: number; vswrIn: number; vswrOut: number }
  }
  noiseFigure?: { hertz: number[]; decibels: number[]; atTest: number }
}

/** Runs one netlist in ngspice. */
export type SpiceRunner = (netlist: string) => Promise<SpiceRun>

/** Called before each measurement: which, and how many are done of how many. */
export type Progress = (label: string, done: number, total: number) => void

/** The AC sweep, per decade: from below an audio amplifier's coupling corners to above its loop's crossover. */
const acSweep = (profile: AmplifierProfile) => `.ac dec 20 0.1 ${profile === 'audio' ? '100meg' : '1g'}`

/** The temperatures the circuit is held at, in °C. */
const TEMPERATURES = [0, 25, 50, 75]
/** Output levels for the power sweep, as fractions of the lowest supply. */
const LEVELS = [0.02, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.05]
/** Frequencies distortion is measured at against frequency, in Hz. */
const DISTORTION_HERTZ = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]
/** Output currents the margins are read at, as fractions of the largest the amplifier delivers. */
const CURRENT_FRACTIONS = [-1, -0.75, -0.5, -0.3, -0.15, -0.05, 0, 0.05, 0.15, 0.3, 0.5, 0.75, 1]
/** Capacitances put across the output, in F. */
const CAPACITANCES = [0, 1e-9, 4.7e-9, 10e-9, 47e-9, 100e-9, 470e-9, 1e-6, 2.2e-6, 4.7e-6, 10e-6]
/** The phase margin a capacitive load may leave, in °. */
const CAPACITIVE_MARGIN = 45
const BOLTZMANN = 1.380649e-23

/**
 * A square wave of `a` volts that starts at 0 V, steps to -a straight away and rises at `period` / 2.
 * Starting at 0 V matters to an amplifier with a coupling capacitor: its operating point then holds
 * no DC that the first step would carry on top of the swing.
 */
const square = (a: number, period: number, edge: number) =>
  `DC 0 PWL(0 0 ${edge} ${-a} ${period / 2} ${-a} ${period / 2 + edge} ${a} ${period} ${a} ${period + edge} ${-a} ${2 * period} ${-a})`

/** A sine run long enough to settle, sampled evenly: what the last `periods` periods hold. */
async function sineRun(b: Bench, run: SpiceRunner, input: string, hertz: number, extraSaves: string[] = [], periods = 8) {
  const step = 1 / hertz / 512
  const stop = (2 * periods) / hertz
  const answer = new Answer(
    await run(
      deck(b, {
        input,
        extra: extraSaves.length ? [`.save all ${extraSaves.join(' ')}`] : [],
        options: 'interp',
        analysis: [`.tran ${step} ${stop} 0 ${step}`],
      }),
    ),
  )
  const time = answer.real('time')
  const window = (values: number[]) => lastWindow(time, values, periods / hertz).values
  return { answer, time, step: (time[time.length - 1] - time[0]) / (time.length - 1), window }
}

/** The average power the supplies deliver over a window, from their currents. */
function supplyWatts(b: Bench, answer: Answer, window: (values: number[]) => number[]) {
  return b.supplies.reduce((sum, s) => {
    const amps = window(answer.real(`i(${s.element})`))
    return sum + (s.volts * -amps.reduce((a, x) => a + x, 0)) / amps.length
  }, 0)
}

/** Each transistor's average dissipation over a window. */
function transistorWatts(b: Bench, answer: Answer, window: (values: number[]) => number[], length: number) {
  return b.circuit.transistors.flatMap((t) => {
    const name = (what: string) => [`@${t.element}[${what}]`, `i(@${t.element}[${what}])`].find((n) => answer.has(n))
    const ic = name('ic')
    const ib = name('ib')
    if (!ic || !ib) return []
    const vc = window(answer.node(t.collector, length))
    const vb = window(answer.node(t.base, length))
    const ve = window(answer.node(t.emitter, length))
    const icv = window(answer.real(ic))
    const ibv = window(answer.real(ib))
    const sum = icv.reduce((a, i, k) => a + (vc[k] - ve[k]) * i + (vb[k] - ve[k]) * ibv[k], 0)
    return [{ ref: t.ref, watts: sum / icv.length }]
  })
}

/** Resistors this small sit in an output stage's emitters: the idle current is read through them. */
const EMITTER_OHMS = 2.2

/** The output stage's idle current at an operating point; see AmplifierReport.dc.idle. */
function idleCurrent(b: Bench, point: OperatingPoint): { through: string[]; amps: number } | undefined {
  const voltsOf = new Map([...b.circuit.nodes].map(([net, node]) => [node, point.volts.get(net) ?? 0]))
  const emitters = b.lines.flatMap((line) => {
    const [element, n1, n2, value] = line.split(/\s+/)
    const ohms = Number(value)
    if (!/^r/i.test(element) || element.toLowerCase() === b.load.element.toLowerCase() || !(ohms > 0 && ohms <= EMITTER_OHMS)) return []
    return [{ element, amps: Math.abs((voltsOf.get(n1) ?? 0) - (voltsOf.get(n2) ?? 0)) / ohms }]
  })
  if (emitters.length) return { through: emitters.map((e) => e.element), amps: emitters.reduce((sum, e) => sum + e.amps, 0) / emitters.length }
  const most = point.transistors.reduce<(typeof point.transistors)[number] | undefined>((best, t) => (!best || Math.abs(t.ic) > Math.abs(best.ic) ? t : best), undefined)
  return most && { through: [most.ref], amps: Math.abs(most.ic) }
}

const transistorSaves = (b: Bench) => b.circuit.transistors.flatMap((t) => [`@${t.element}[ic]`, `@${t.element}[ib]`])

/**
 * Measures the circuit as an amplifier: every measurement of the setup's profile, one after the other.
 * A measurement that fails leaves a problem in the report and the others still run.
 */
export async function runAmplifierTest(circuit: SpiceCircuit, setup: AmplifierSetup, run: SpiceRunner, progress: Progress = () => {}): Promise<AmplifierReport> {
  const b = amplifierBench(circuit, setup)
  // Without a loop break the circuit is taken to have no feedback loop, e.g. a follower: what needs the loop gain does not run.
  const measured = PROFILE_MEASUREMENTS[setup.profile].filter((id) => circuit.loop || !NEEDS_LOOP.includes(id))
  const testPeak = Math.sqrt(2 * setup.watts * b.load.ohms)
  const report: AmplifierReport = { setup, loadOhms: b.load.ohms, testPeak, measured, problems: {} }
  const lowestSupply = Math.min(...b.supplies.map((s) => Math.abs(s.volts)))
  /** The input's peak for an output peak of `peak`, once the gain is known. */
  const inputFor = (peak: number) => peak / (report.response?.gain ?? 1)
  const sine = (peak: number, hertz: number) => `DC 0 SIN(0 ${inputFor(peak)} ${hertz})`

  const steps: Record<MeasurementId, () => Promise<void>> = {
    dc: async () => {
      const saves = transistorSaves(b).join(' ')
      const answer = await run(deck(b, { extra: [`.save all ${saves}`], options: 'temp=25', analysis: ['.op'] }))
      const point = readOperatingPoint(circuit, answer.vectors)
      const idle = idleCurrent(b, point)
      report.dc = {
        point,
        offset: point.volts.get(setup.output) ?? 0,
        watts: point.dcSources.reduce((sum, s) => sum + s.volts * s.amps, 0),
        ...(idle ? { idle } : {}),
        dissipation: point.transistors.map((t) => ({ ref: t.ref, watts: t.vce * t.ic + t.vbe * t.ib })),
      }
    },
    temperature: async () => {
      const saves = transistorSaves(b).join(' ')
      const offset: number[] = []
      const idle: number[] = []
      for (const celsius of TEMPERATURES) {
        const answer = await run(deck(b, { extra: [`.save all ${saves}`], options: `temp=${celsius}`, analysis: ['.op'] }))
        const point = readOperatingPoint(circuit, answer.vectors)
        offset.push(point.volts.get(setup.output) ?? 0)
        idle.push(idleCurrent(b, point)?.amps ?? NaN)
      }
      const slope = (values: number[]) => (values[2] - values[1]) / (TEMPERATURES[2] - TEMPERATURES[1])
      report.temperature = { celsius: TEMPERATURES, offset, idle, offsetDrift: slope(offset), idleDrift: slope(idle) }
    },
    response: async () => {
      const answer = new Answer(await run(deck(b, { input: 'DC 0 AC 1', analysis: [acSweep(setup.profile)] })))
      const hertz = answer.real('frequency')
      const out = answer.complex(`v(${b.output.node})`)
      const decibels = out.map((v) => db(abs(v)))
      const degrees = degreesOf(out)
      const current = answer.complex(`i(${b.input.element})`)
      const inputOhms = current.map((i) => 1 / abs(i))
      const found = corners(hertz, decibels, setup.hertz)
      report.response = {
        hertz,
        decibels,
        degrees,
        gain: 10 ** (interpolate(hertz, decibels, setup.hertz, true)! / 20),
        phase: interpolate(hertz, degrees, setup.hertz, true)!,
        ...found,
        groupDelay: groupDelay(hertz, degrees, setup.hertz),
        inputOhms,
      }
    },
    loop: async () => {
      const loop = circuit.loop
      if (!loop) throw new Error('Choose where to break the loop to measure the loop gain and its margins')
      const answer = new Answer(await run(deck(b, { loopDriven: true, analysis: [acSweep(setup.profile)] })))
      const hertz = answer.real('frequency')
      const x = answer.complex(`v(${loop.x})`)
      const y = answer.complex(`v(${loop.y})`)
      const gain = x.map((v, k) => {
        const t = div(v, y[k])
        return { real: -t.real, img: -t.img }
      })
      const decibels = gain.map((g) => db(abs(g)))
      const degrees = degreesOf(gain)
      const atTest = interpolate(hertz, decibels, setup.hertz, true)!
      report.loop = { hertz, decibels, degrees, margins: margins(hertz, decibels, degrees), atTest, openLoopAtTest: atTest + db(report.response?.gain ?? 1) }
    },
    outputImpedance: async () => {
      // With the load in place, as it may also bias the output stage; the load is then taken out of the answer.
      const answer = new Answer(await run(deck(b, { extra: [`I_ZOUT 0 ${b.output.node} DC 0 AC 1`], analysis: [acSweep(setup.profile)] })))
      const hertz = answer.real('frequency')
      const one = { real: 1, img: 0 }
      const ohms = answer.complex(`v(${b.output.node})`).map((z) => {
        const admittance = sub(div(one, z), { real: 1 / b.load.ohms, img: 0 })
        return abs(div(one, admittance))
      })
      const atTest = interpolate(hertz, ohms, setup.hertz, true)!
      report.outputImpedance = { hertz, ohms, atTest, dampingFactor: b.load.ohms / atTest }
    },
    supplyRejection: async () => {
      const response = report.response
      if (!response) throw new Error('Needs the frequency response')
      const supplies = []
      let hertz: number[] = []
      for (const supply of b.supplies) {
        const answer = new Answer(await run(deck(b, { supplyRipple: supply.element, analysis: [acSweep(setup.profile)] })))
        hertz = answer.real('frequency')
        // Referred to the input: how much smaller the ripple's effect is than the signal's.
        const decibels = answer.complex(`v(${b.output.node})`).map((v, k) => response.decibels[k] - db(abs(v)))
        supplies.push({ net: supply.net, decibels, atTest: interpolate(hertz, decibels, setup.hertz, true)! })
      }
      report.supplyRejection = { hertz, supplies }
    },
    noise: async () => {
      const answer = new Answer(await run(deck(b, { input: 'DC 0 AC 1', analysis: [`.noise v(${b.output.node}) ${b.input.element} dec 20 10 ${setup.profile === 'audio' ? '100k' : '100meg'}`] })))
      const hertz = answer.real('frequency')
      const output = answer.real('onoise_spectrum')
      const input = answer.real('inoise_spectrum')
      report.noise = { hertz, output, input, outputRms: bandRms(hertz, output, 20, 20000), inputAtTest: interpolate(hertz, input, setup.hertz, true)! }
    },
    distortion: async () => {
      const { answer, window, step } = await sineRun(b, run, sine(testPeak, setup.hertz), setup.hertz, [], 10)
      const values = window(answer.real(`v(${b.output.node})`))
      const amplitudes = harmonics(values, step, setup.hertz, 10)
      const thd = thdOf(amplitudes)
      const noiseRms = report.noise?.outputRms
      const signalRms = amplitudes[0] / Math.SQRT2
      const harmonicRms = (thd * amplitudes[0]) / Math.SQRT2
      report.distortion = {
        harmonics: amplitudes,
        thd,
        ...(noiseRms === undefined ? {} : { thdPlusNoise: Math.hypot(harmonicRms, noiseRms) / signalRms, snr: db(signalRms / noiseRms) }),
        spectrum: (({ hertz, dbc }) => ({ x: hertz, y: dbc }))(spectrum(values, step, setup.hertz, Math.max(20000, setup.hertz * 12))),
      }
    },
    power: async () => {
      const watts: number[] = []
      const thd: number[] = []
      const gainDb: number[] = []
      const inputPeaks: number[] = []
      const dissipation = new Map<string, number>()
      const points: { peak: number; thd: number; watts: number; efficiency: number; added: number; inputPeak: number }[] = []
      const measure = async (outputPeak: number) => {
        const inputPeak = inputFor(outputPeak)
        const { answer, window, step } = await sineRun(b, run, `DC 0 SIN(0 ${inputPeak} ${setup.hertz})`, setup.hertz, transistorSaves(b), 4)
        const out = window(answer.real(`v(${b.output.node})`))
        const amplitudes = harmonics(out, step, setup.hertz, 10)
        const outWatts = (amplitudes[0] * amplitudes[0]) / 2 / b.load.ohms
        const vin = window(answer.real(`v(${b.input.node})`))
        const iin = window(answer.real(`i(${b.input.element})`))
        const inWatts = -vin.reduce((sum, v, k) => sum + v * iin[k], 0) / vin.length
        const dc = supplyWatts(b, answer, window)
        for (const t of transistorWatts(b, answer, window, answer.real('time').length)) dissipation.set(t.ref, Math.max(dissipation.get(t.ref) ?? -Infinity, t.watts))
        const point = { peak: amplitudes[0], thd: thdOf(amplitudes), watts: outWatts, efficiency: outWatts / dc, added: (outWatts - inWatts) / dc, inputPeak }
        points.push(point)
        return point
      }
      for (const fraction of LEVELS) {
        const point = await measure(fraction * lowestSupply)
        if (point.thd > 0.1) break
      }
      // Narrows down the level of 1% THD between the last level below it and the first above.
      const sorted = () => [...points].sort((p, q) => p.inputPeak - q.inputPeak)
      let below = sorted().filter((p) => p.thd < 0.01).pop()
      let above = sorted().find((p) => p.thd >= 0.01)
      if (below && above) {
        for (let k = 0; k < 6; k++) {
          const mid = await measure(((below.inputPeak + above.inputPeak) / 2) * (report.response?.gain ?? 1))
          if (mid.thd < 0.01) below = mid
          else above = mid
        }
      }
      const small = sorted()[0]
      for (const p of sorted()) {
        watts.push(p.watts)
        thd.push(p.thd)
        gainDb.push(db(p.peak / p.inputPeak))
        inputPeaks.push(p.inputPeak)
      }
      const smallGain = db(small.peak / small.inputPeak)
      // Where the gain has dropped 1 dB, between the levels on either side.
      const compressed = gainDb.findIndex((g) => g < smallGain - 1)
      const compression =
        compressed > 0
          ? watts[compressed - 1] + ((smallGain - 1 - gainDb[compressed - 1]) / (gainDb[compressed] - gainDb[compressed - 1])) * (watts[compressed] - watts[compressed - 1])
          : undefined
      const clip = below
      report.power = {
        watts,
        thd,
        gainDb,
        ...(clip
          ? { clip: { watts: clip.watts, peak: clip.peak, amps: clip.peak / b.load.ohms, efficiency: clip.efficiency, addedEfficiency: clip.added } }
          : {}),
        ...(compression === undefined ? {} : { compression }),
        ...(clip && report.noise ? { dynamicRange: db(clip.peak / Math.SQRT2 / report.noise.outputRms) } : {}),
        dissipation: [...dissipation].map(([ref, w]) => ({ ref, watts: w })),
      }
    },
    step: async () => {
      const high = report.response?.high ?? 100e3
      const period = Math.max(20 / high, 10e-6)
      const edge = Math.min(0.02 / high, period / 1000)
      const sample = Math.min(1 / high / 50, period / 2000)
      const response = async (outputPeak: number) => {
        const answer = new Answer(
          await run(
            deck(b, {
              input: square(inputFor(outputPeak), period, edge),
              options: 'interp',
              analysis: [`.tran ${sample} ${1.5 * period} 0 ${sample}`],
            }),
          ),
        )
        const time = answer.real('time')
        const values = answer.real(`v(${b.output.node})`)
        const rise = stepMetrics(time, values, period / 2, period, period * 0.2)
        const fall = stepMetrics(time, values, period, 1.5 * period, period * 0.2)
        return { rise: { ...rise, wave: { x: time, y: values } }, fall }
      }
      const small = await response(Math.min(0.5, testPeak))
      const large = await response(0.8 * (report.power?.clip?.peak ?? lowestSupply * 0.7))
      const slew = Math.min(large.rise.slew, large.fall.slew)
      const fullPeak = report.power?.clip?.peak
      report.step = {
        small: small.rise,
        smallFall: small.fall,
        large: large.rise,
        largeFall: large.fall,
        ...(fullPeak ? { fullPowerBandwidth: slew / (2 * Math.PI * fullPeak) } : {}),
      }
    },
    distortionVsFrequency: async () => {
      const y: number[] = []
      for (const hertz of DISTORTION_HERTZ) {
        const { answer, window, step } = await sineRun(b, run, sine(testPeak, hertz), hertz, [], 4)
        y.push(thdOf(harmonics(window(answer.real(`v(${b.output.node})`)), step, hertz, 10)))
      }
      report.distortionVsFrequency = { x: DISTORTION_HERTZ, y }
    },
    intermodulation: async () => {
      // CCIF: 19 and 20 kHz of equal size, together as high as the test level's sine.
      const a = inputFor(testPeak) / 2
      const step = 1 / 20e3 / 100
      const answer = new Answer(
        await run(
          deck(b, {
            inputLines: [`${b.input.element} ${b.input.node} tone2 DC 0 SIN(0 ${a} 19k)`, `V_TONE2 tone2 0 DC 0 SIN(0 ${a} 20k)`],
            options: 'interp',
            analysis: [`.tran ${step} 2m 0 ${step}`],
          }),
        ),
      )
      const time = answer.real('time')
      const { values, step: dt } = lastWindow(time, answer.real(`v(${b.output.node})`), 1e-3)
      const tone = (f: number) => toneAmplitude(values, dt, f)
      report.intermodulation = { fraction: Math.hypot(tone(1e3), tone(18e3), tone(21e3)) / tone(20e3) }
    },
    twoTone: async () => {
      // Two tones a tenth of the test frequency apart, each a quarter of the test level's power.
      const f1 = setup.hertz
      const f2 = setup.hertz * 1.1
      const a = inputFor(testPeak) / 2
      const window = 10 / setup.hertz
      const step = 1 / f2 / 256
      const answer = new Answer(
        await run(
          deck(b, {
            inputLines: [`${b.input.element} ${b.input.node} tone2 DC 0 SIN(0 ${a} ${f1})`, `V_TONE2 tone2 0 DC 0 SIN(0 ${a} ${f2})`],
            options: 'interp',
            analysis: [`.tran ${step} ${2 * window} 0 ${step}`],
          }),
        ),
      )
      const { values, step: dt } = lastWindow(answer.real('time'), answer.real(`v(${b.output.node})`), window)
      const tone = toneAmplitude(values, dt, f1)
      const im3 = Math.max(toneAmplitude(values, dt, 2 * f1 - f2), toneAmplitude(values, dt, 2 * f2 - f1))
      const toneWatts = (tone * tone) / 2 / b.load.ohms
      const im3Dbc = db(im3 / tone)
      // The third-order products rise 3 dB for each dB of the tones: they meet half the distance on.
      report.twoTone = { toneWatts, im3Dbc, outputIp3Watts: toneWatts * 10 ** (-im3Dbc / 20) }
    },
    clipping: async () => {
      // A square that would drive the output twice as far as it goes; how long the output stays at its limit once the input turns.
      const clipPeak = report.power?.clip?.peak ?? lowestSupply
      const a = inputFor(2 * clipPeak)
      const period = 1 / setup.hertz
      const edge = period / 1000
      const sample = period / 4000
      const answer = new Answer(
        await run(
          deck(b, {
            input: square(a, period, edge),
            options: 'interp',
            analysis: [`.tran ${sample} ${1.5 * period} 0 ${sample}`],
          }),
        ),
      )
      const time = answer.real('time')
      const values = answer.real(`v(${b.output.node})`)
      const turn = period
      const before = interpolate(time, values, turn - edge)!
      const leave = before - Math.sign(before) * 0.1 * 2 * clipPeak
      const k = time.findIndex((t, i) => t > turn && (values[i] - leave) * Math.sign(before) <= 0)
      report.clipping = { seconds: k < 0 ? NaN : time[k] - turn }
    },
    marginsVsCurrent: async () => {
      if (!circuit.loop) throw new Error('Choose where to break the loop to measure the loop gain and its margins')
      const loop = circuit.loop
      const largest = report.power?.clip?.amps ?? 1
      const amps: number[] = []
      const phaseMargin: number[] = []
      const gainMargin: number[] = []
      for (const fraction of CURRENT_FRACTIONS) {
        const current = fraction * largest
        try {
          // A DC current drawn from the output: the output stage delivers it while the feedback holds the output at 0 V.
          const answer = new Answer(await run(deck(b, { loopDriven: true, extra: [`I_LOAD ${b.output.node} 0 DC ${current}`], analysis: [acSweep(setup.profile)] })))
          const hertz = answer.real('frequency')
          const x = answer.complex(`v(${loop.x})`)
          const y = answer.complex(`v(${loop.y})`)
          const gain = x.map((v, k) => {
            const t = div(v, y[k])
            return { real: -t.real, img: -t.img }
          })
          const m = margins(hertz, gain.map((g) => db(abs(g))), degreesOf(gain))
          amps.push(current)
          phaseMargin.push(m.phaseMargin ?? NaN)
          gainMargin.push(m.gainMargin ?? NaN)
        } catch {
          // A current the circuit cannot deliver has no operating point: it is left out.
        }
      }
      report.marginsVsCurrent = { amps, phaseMargin, gainMargin }
    },
    capacitiveLoad: async () => {
      if (!circuit.loop) throw new Error('Choose where to break the loop to measure the loop gain and its margins')
      const loop = circuit.loop
      const phaseMargin: number[] = []
      for (const farads of CAPACITANCES) {
        const answer = new Answer(
          await run(deck(b, { loopDriven: true, extra: farads > 0 ? [`C_LOAD ${b.output.node} 0 ${farads}`] : [], analysis: [acSweep(setup.profile)] })),
        )
        const hertz = answer.real('frequency')
        const x = answer.complex(`v(${loop.x})`)
        const y = answer.complex(`v(${loop.y})`)
        const gain = x.map((v, k) => {
          const t = div(v, y[k])
          return { real: -t.real, img: -t.img }
        })
        phaseMargin.push(margins(hertz, gain.map((g) => db(abs(g))), degreesOf(gain)).phaseMargin ?? NaN)
      }
      const first = phaseMargin.findIndex((pm) => !(pm >= CAPACITIVE_MARGIN))
      let largest: number | undefined
      if (first > 0) {
        const [c0, c1, p0, p1] = [CAPACITANCES[first - 1], CAPACITANCES[first], phaseMargin[first - 1], phaseMargin[first]]
        const f = Number.isNaN(p1) ? 0 : (p0 - CAPACITIVE_MARGIN) / (p0 - p1)
        largest = c0 === 0 ? c1 * f : Math.exp(Math.log(c0) + (Math.log(c1) - Math.log(c0)) * f)
      } else if (first < 0) largest = Infinity
      report.capacitiveLoad = { farads: CAPACITANCES, phaseMargin, ...(largest === undefined ? {} : { largest }) }
    },
    sParameters: async () => {
      // Both ports in the reference impedance; a 2 V source behind a port sends 1 V towards it.
      const z0 = setup.ohms
      const port2 = [`R_PORT2 ${b.output.node} p2 ${z0}`]
      const forward = new Answer(
        await run(
          deck(b, {
            inputLines: [`${b.input.element} p1 0 DC 0 AC 2`, `R_PORT1 p1 ${b.input.node} ${z0}`],
            load: [...port2, 'V_PORT2 p2 0 DC 0'],
            analysis: [acSweep(setup.profile)],
          }),
        ),
      )
      const reverse = new Answer(
        await run(
          deck(b, {
            inputLines: [`R_PORT1 ${b.input.node} 0 ${z0}`],
            load: [...port2, 'V_PORT2 p2 0 DC 0 AC 2'],
            analysis: [acSweep(setup.profile)],
          }),
        ),
      )
      const hertz = forward.real('frequency')
      const one = { real: 1, img: 0 }
      const s11 = forward.complex(`v(${b.input.node})`).map((v) => sub(v, one))
      const s21 = forward.complex(`v(${b.output.node})`)
      const s12 = reverse.complex(`v(${b.input.node})`)
      const s22 = reverse.complex(`v(${b.output.node})`).map((v) => sub(v, one))
      const k: number[] = []
      const mu: number[] = []
      s11.forEach((a, i) => {
        const delta = sub(mul(a, s22[i]), mul(s12[i], s21[i]))
        const product = abs(mul(s12[i], s21[i]))
        k.push((1 - abs(a) ** 2 - abs(s22[i]) ** 2 + abs(delta) ** 2) / (2 * product))
        mu.push((1 - abs(a) ** 2) / (abs(sub(s22[i], mul(delta, conj(a)))) + product))
      })
      const at = (values: number[]) => interpolate(hertz, values, setup.hertz, true)!
      const m11 = s11.map(abs)
      const m22 = s22.map(abs)
      const vswr = (m: number) => (1 + m) / (1 - m)
      report.sParameters = {
        hertz,
        s11: m11.map(db),
        s21: s21.map((v) => db(abs(v))),
        s12: s12.map((v) => db(abs(v))),
        s22: m22.map(db),
        k,
        mu,
        atTest: {
          s11: db(at(m11)),
          s21: db(at(s21.map(abs))),
          s12: db(at(s12.map(abs))),
          s22: db(at(m22)),
          k: at(k),
          mu: at(mu),
          vswrIn: vswr(at(m11)),
          vswrOut: vswr(at(m22)),
        },
      }
    },
    noiseFigure: async () => {
      // A source of the reference impedance at 290 K: the noise figure is how much the amplifier adds to its noise.
      const z0 = setup.ohms
      const answer = new Answer(
        await run(
          deck(b, {
            inputLines: [`${b.input.element} p1 0 DC 0 AC 1`, `R_PORT1 p1 ${b.input.node} ${z0}`],
            options: 'temp=16.85',
            analysis: [`.noise v(${b.output.node}) ${b.input.element} dec 20 10 ${setup.profile === 'audio' ? '100k' : '1g'}`],
          }),
        ),
      )
      const hertz = answer.real('frequency')
      const input = answer.real('inoise_spectrum')
      const source = 4 * BOLTZMANN * 290 * z0
      const decibels = input.map((v) => 10 * Math.log10((v * v) / source))
      report.noiseFigure = { hertz, decibels, atTest: interpolate(hertz, decibels, setup.hertz, true)! }
    },
  }

  for (const [k, id] of measured.entries()) {
    progress(MEASUREMENT_LABELS[id], k, measured.length)
    try {
      await steps[id]()
    } catch (e) {
      report.problems[id] = e instanceof Error ? e.message : String(e)
    }
  }
  progress('Done', measured.length, measured.length)
  return report
}
