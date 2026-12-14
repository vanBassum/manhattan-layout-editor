import { resolvedDefinition } from '../model/definitions'
import { refPrefix } from '../model/footprintTemplates'
import { isGroundNet, isRealNet } from '../model/netlist'
import type { BodeRange, ComponentDefinition, TransientRange, LoopBreak, NetComponent, Netlist, Simulation, Source, WaveSource } from '../model/types'

// Turns the schematic into an ngspice netlist and reads ngspice's answers back onto nets and parts.

const SCALES: Record<string, number> = { p: 1e-12, n: 1e-9, u: 1e-6, µ: 1e-6, m: 1e-3, '': 1, R: 1, k: 1e3, K: 1e3, M: 1e6, G: 1e9 }

/**
 * A part value as a number: "12k", "4k7", "2.2uF", "80Ω", "100n", "2R2", "1mA"; also a frequency or time, "1MHz", "2.5 µs". M is mega, as written on
 * parts, where SPICE would read milli; that is why values go to ngspice as plain numbers.
 * Undefined for text that is no value.
 */
export function partValue(text: string): number | undefined {
  const match = text.trim().match(/^(\d+(?:\.\d+)?)\s*([pnuµmkKMGR]?)(\d*)\s*(Ω|ohms?|F|Hz|H|s|A)?$/)
  if (!match) return undefined
  const [, number, prefix, decimals] = match
  // Digits after the prefix are decimals ("4k7"), so only after a prefix and a whole number.
  if (decimals && (number.includes('.') || !prefix)) return undefined
  return Number(decimals ? `${number}.${decimals}` : number) * SCALES[prefix]
}

export interface SpiceTransistor {
  ref: string
  /** The element name ngspice knows it by. */
  element: string
  collector: string
  base: string
  emitter: string
  /** The part's pin number for each terminal. */
  pins: TransistorPins
}

/** A transistor's pin number for each of its terminals. */
export interface TransistorPins {
  collector: string
  base: string
  emitter: string
}

export interface SpiceCircuit {
  /** The circuit for ngspice, without an analysis or `.end`. */
  lines: string[]
  /** The ngspice node of each net; every ground net is node 0. */
  nodes: Map<string, string>
  transistors: SpiceTransistor[]
  /** Each source with the element ngspice knows it by. */
  sources: (Source & { element: string })[]
  /**
   * Where the loop is broken for its loop gain: a 0 V source from the net's node `x` to the node `y`
   * the broken pin then sits on, so that nothing changes until a loop-gain run drives it.
   */
  loop?: { element: string; x: string; y: string; at: LoopBreak }
}

/** The source that breaks the loop, and the node the broken pin moves to. */
const LOOP_ELEMENT = 'V_LOOP'
const LOOP_NODE = 'loop_break'

/** The wave sources, slowest first: the slowest sets how long a transient run lasts. */
export const waveSources = (sources: Source[]): WaveSource[] =>
  sources.filter((s): s is WaveSource => s.shape !== 'dc').sort((a, b) => a.hertz - b.hertz)

/**
 * The source's voltage for ngspice. A wave starts at 0 V, like a generator that was off, so the
 * operating point ngspice finds before a run is the circuit at rest. A square wave is a repeating
 * piecewise-linear wave because a PULSE would start at its low level; its first edge, from 0 V,
 * swings half as far and so takes half the edge time.
 */
function sourceVoltage(source: Source): string {
  if (source.shape === 'dc') return `DC ${source.volts}`
  if (source.shape === 'sine') return `DC 0 SIN(0 ${source.volts} ${source.hertz})`
  const { volts, hertz, edgeSeconds } = source
  const period = 1 / hertz
  const halfEdge = edgeSeconds / 2
  const points = [
    [0, 0],
    [halfEdge, volts],
    [period / 2 - halfEdge, volts],
    [period / 2 + halfEdge, -volts],
    [period - halfEdge, -volts],
    [period + halfEdge, volts],
  ]
  // r= repeats the wave from the end of its first rising edge.
  return `DC 0 PWL(${points.flat().join(' ')}) r=${halfEdge}`
}

/**
 * A node name for each net that ngspice accepts and gives back unchanged: it lowercases names, so a
 * net is only called by its own name when that stays unique in lower case.
 */
function nodeNames(nets: string[]): Map<string, string> {
  const nodes = new Map<string, string>()
  const taken = new Set(['0'])
  nets.forEach((net, k) => {
    if (isGroundNet(net)) {
      nodes.set(net, '0')
      return
    }
    const own = net.toLowerCase()
    const node = /^[a-z_][a-z0-9_]*$/.test(own) && !taken.has(own) ? own : `n${k + 1}`
    taken.add(node)
    nodes.set(net, node)
  })
  return nodes
}

/** The element name: the ref when it already starts with the element's letter, e.g. R1 or Q2; else prefixed, e.g. DLED1. */
const elementName = (letter: string, ref: string) => (ref.toUpperCase().startsWith(letter) ? ref : `${letter}${ref}`)

const PASSIVES: Record<string, string> = { R: 'R', RL: 'R', C: 'C', L: 'L' }

/** An ideal current source, e.g. I1 "1mA": it drives its current out of pin 2, back in at pin 1. */
export const isCurrentSource = (component: NetComponent) => refPrefix(component.ref) === 'I' && component.pins.length === 2

const isTransistor = (component: NetComponent) => refPrefix(component.ref) === 'Q'
const isDiode = (component: NetComponent) => ['D', 'LED'].includes(refPrefix(component.ref))

/** A trimmer's wiper: the pin its definition calls W. Undefined for any other part. */
const wiperOf = (component: NetComponent, definition: ComponentDefinition) =>
  component.pins.length === 3 ? definition.pins.find((p) => p.name === 'W')?.number : undefined

/** The trimmers of the netlist, whose wiper position the simulation needs, in netlist order. */
export const trimmersOf = (netlist: Netlist, definitions: Record<string, ComponentDefinition> | undefined): NetComponent[] =>
  netlist.components.filter((c) => wiperOf(c, resolvedDefinition(c, definitions).definition) !== undefined)

/**
 * A wiper never quite reaches an end: it keeps some contact resistance. It also keeps ngspice from
 * a 0 Ω resistor, which it cannot solve.
 */
const WIPER_CONTACT_OHMS = 1e-3

/** The part values that need a SPICE model, each with the refs of its parts, in netlist order. */
export function valuesNeedingModels(netlist: Netlist): Map<string, string[]> {
  const values = new Map<string, string[]>()
  for (const c of netlist.components) {
    if (!isTransistor(c) && !isDiode(c)) continue
    values.set(c.value, [...(values.get(c.value) ?? []), c.ref])
  }
  return values
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const definesModel = (text: string, name: string) => new RegExp(`^\\s*\\.model\\s+${escapeRegExp(name)}\\s`, 'im').test(text)

/**
 * The ngspice circuit of the schematic's netlist, powered and driven by the simulation's sources. Throws one
 * error listing every part it cannot simulate: unreadable values, missing models, unknown kinds.
 */
export function spiceCircuit(netlist: Netlist, definitions: Record<string, ComponentDefinition> | undefined, simulation: Simulation): SpiceCircuit {
  const nets = [...new Set(netlist.components.flatMap((c) => c.pins.map((p) => p.net).filter(isRealNet)))]
  const nodes = nodeNames(nets)
  const problems: string[] = []
  const lines = ['* Manhattan schematic']
  const transistors: SpiceTransistor[] = []
  const usedModels = new Set<string>()

  let loop: SpiceCircuit['loop']
  const broken = simulation.loopBreak
  if (broken) {
    const net = netlist.components.find((c) => c.ref === broken.ref)?.pins.find((p) => p.number === broken.pin)?.net
    const where = `Loop break at ${broken.ref} pin ${broken.pin}`
    if (net === undefined) problems.push(`${where}: there is no such pin`)
    else if (!isRealNet(net)) problems.push(`${where}: that pin is on no net`)
    else if (isGroundNet(net)) problems.push(`${where}: that pin is on ground`)
    else {
      loop = { element: LOOP_ELEMENT, x: nodes.get(net)!, y: LOOP_NODE, at: broken }
      lines.push(`${LOOP_ELEMENT} ${LOOP_NODE} ${loop.x} DC 0`)
    }
  }

  for (const component of netlist.components) {
    const nodeOfPin = (number: string) => {
      if (loop && component.ref === loop.at.ref && number === loop.at.pin) return loop.y
      const net = component.pins.find((p) => p.number === number)?.net ?? ''
      // A pin on no net still needs a node of its own; ngspice then says what is wrong with it.
      return isRealNet(net) ? nodes.get(net)! : `nc_${component.ref}_${number}`.toLowerCase()
    }
    try {
      const line = partLine(component, resolvedDefinition(component, definitions).definition, simulation, nodeOfPin)
      lines.push(line.text)
      if (line.model) usedModels.add(line.model)
      if (line.transistor) transistors.push(line.transistor)
    } catch (e) {
      problems.push((e as Error).message)
    }
  }

  const sources = simulation.sources.map((source, k) => {
    const node = nodes.get(source.net)
    if (node === undefined) problems.push(`Source on ${source.net}: no part is on that net`)
    else if (node === '0') problems.push(`Source on ${source.net}: that is ground`)
    else if (simulation.sources.findIndex((s) => s.net === source.net) < k) problems.push(`Source on ${source.net}: another source already drives that net`)
    else if (source.shape === 'square' && source.edgeSeconds >= 1 / source.hertz / 2) {
      problems.push(`Source on ${source.net}: its rise/fall time must be shorter than half its period`)
    }
    const element = `V_${node}`
    lines.push(`${element} ${node} 0 ${sourceVoltage(source)}`)
    return { ...source, element }
  })
  if (sources.length === 0) problems.push('Add a source: nothing powers the circuit')

  if (problems.length) throw new Error(problems.join('\n'))
  for (const model of usedModels) lines.push(simulation.models[model].trim())
  return { lines, nodes, transistors, sources, ...(loop ? { loop } : {}) }
}

interface PartLine {
  text: string
  /** The model it uses, by part value. */
  model?: string
  transistor?: SpiceTransistor
}

function partLine(
  component: NetComponent,
  definition: ComponentDefinition,
  simulation: Simulation,
  nodeOfPin: (number: string) => string,
): PartLine {
  const { ref, value } = component
  const prefix = refPrefix(ref)
  const passive = PASSIVES[prefix]
  if (passive && component.pins.length === 2) {
    const number = partValue(value)
    if (number === undefined) throw new Error(`${ref}: cannot read "${value}" as a value`)
    const [a, b] = component.pins
    return { text: `${elementName(passive, ref)} ${nodeOfPin(a.number)} ${nodeOfPin(b.number)} ${number}` }
  }

  if (isCurrentSource(component)) {
    const amps = partValue(value)
    if (amps === undefined) throw new Error(`${ref}: cannot read "${value}" as a current`)
    // ngspice's current flows from the first node through the source to the second: out of pin 2.
    const [a, b] = component.pins
    return { text: `${elementName('I', ref)} ${nodeOfPin(a.number)} ${nodeOfPin(b.number)} DC ${amps}` }
  }

  const wiper = wiperOf(component, definition)
  if (wiper !== undefined) {
    const ohms = partValue(value)
    if (ohms === undefined) throw new Error(`${ref}: cannot read "${value}" as a value`)
    const position = simulation.trimmers?.[ref]
    if (position === undefined) throw new Error(`${ref}: set its wiper position under Trimmers`)
    // Two resistors meeting at the wiper: from the first end to the wiper, and on to the other end.
    const [first, last] = component.pins.filter((p) => p.number !== wiper)
    const element = elementName('R', ref)
    const toWiper = Math.max(ohms * position, WIPER_CONTACT_OHMS)
    const fromWiper = Math.max(ohms * (1 - position), WIPER_CONTACT_OHMS)
    return {
      text: [
        `${element}_1 ${nodeOfPin(first.number)} ${nodeOfPin(wiper)} ${toWiper}`,
        `${element}_2 ${nodeOfPin(wiper)} ${nodeOfPin(last.number)} ${fromWiper}`,
      ].join('\n'),
    }
  }

  if (!isTransistor(component) && !isDiode(component)) throw new Error(`${ref}: parts like this cannot be simulated yet`)
  const model = simulation.models[value]
  if (model === undefined) throw new Error(`${ref}: no SPICE model for "${value}"`)
  if (!definesModel(model, value)) throw new Error(`${ref}: the model for "${value}" does not start with ".model ${value}"`)
  const pinNumber = (name: string) => {
    const number = definition.pins.find((p) => p.name === name)?.number
    if (number === undefined) throw new Error(`${ref}: its definition "${definition.name}" names no pin ${name}`)
    return number
  }
  const pinCalled = (name: string) => nodeOfPin(pinNumber(name))
  if (isDiode(component)) return { text: `${elementName('D', ref)} ${pinCalled('A')} ${pinCalled('K')} ${value}`, model: value }
  const element = elementName('Q', ref)
  const [collector, base, emitter] = [pinCalled('C'), pinCalled('B'), pinCalled('E')]
  return {
    text: `${element} ${collector} ${base} ${emitter} ${value}`,
    model: value,
    transistor: { ref, element, collector, base, emitter, pins: { collector: pinNumber('C'), base: pinNumber('B'), emitter: pinNumber('E') } },
  }
}

/** The netlist that asks ngspice for the DC operating point, with each transistor's base and collector current. */
export function operatingPointNetlist(circuit: SpiceCircuit): string {
  const currents = circuit.transistors.flatMap((t) => [`@${t.element}[ic]`, `@${t.element}[ib]`]).join(' ')
  return [...circuit.lines, `.save all ${currents}`.trim(), '.op', '.end'].join('\n')
}

/** Periods of the slowest wave a transient run shows, and the time steps per period of the fastest. */
const TRANSIENT_PERIODS = 5
const STEPS_PER_PERIOD = 200

/** The netlist that asks ngspice how the circuit responds to its wave sources over a few periods. */
/**
 * A transient over `range`, or else five periods of the slowest wave source in steps fine enough for
 * the fastest. Without a range it needs a wave source; with one it also shows a circuit starting up.
 */
export function transientNetlist(circuit: SpiceCircuit, range?: TransientRange): string {
  const waves = waveSources(circuit.sources)
  if (waves.length === 0 && !range) throw new Error('Add a square or sine source, or set how long to run, to see how the circuit responds over time')
  const stop = range?.stopSeconds ?? TRANSIENT_PERIODS * (1 / waves[0].hertz)
  const step = range?.stepSeconds ?? (waves.length > 0 ? 1 / waves[waves.length - 1].hertz / STEPS_PER_PERIOD : stop / 1000)
  return [...circuit.lines, `.tran ${Math.min(step, stop / 10)} ${stop}`, '.end'].join('\n')
}

export interface Transient {
  /** Seconds since the sources started. */
  time: number[]
  /** Volts on each net at each time; ground nets are left out. */
  volts: Map<string, number[]>
}

/** The waveforms from ngspice's answer to transientNetlist. Throws when one it should hold is missing. */
export function readTransient(circuit: SpiceCircuit, vectors: SpiceVector[]): Transient {
  const byName = new Map(vectors.map((v) => [v.name.toLowerCase(), v.values]))
  const read = (name: string) => {
    const values = byName.get(name)
    if (!values || !values.every((v) => typeof v === 'number')) throw new Error(`ngspice gave no waveform for ${name}`)
    return values as number[]
  }
  const nets = [...circuit.nodes].filter(([, node]) => node !== '0')
  return { time: read('time'), volts: new Map(nets.map(([net, node]) => [net, read(`v(${node})`)])) }
}

/** The sweep a Bode plot takes until the user sets one: from below audio to well past it. */
export const DEFAULT_BODE_RANGE: BodeRange = { startHertz: 1, stopHertz: 10e6 }

/** Frequencies per decade a Bode plot sweeps: smooth enough to read a corner from. */
const BODE_POINTS_PER_DECADE = 20

/**
 * The wave source a Bode plot drives the circuit with; the slowest, as for a transient. Its shape and
 * frequency do not matter here: it becomes a 1 V sine at every frequency of the sweep.
 */
export const bodeInput = (circuit: SpiceCircuit) => waveSources(circuit.sources)[0] as (WaveSource & { element: string }) | undefined

/**
 * The netlist that asks ngspice for the small-signal response at each frequency of `range`. The input
 * source drives 1 V there, so a net's voltage is the gain from the input to that net; every other
 * source holds still, as a supply does.
 */
export function bodeNetlist(circuit: SpiceCircuit, range: BodeRange): string {
  const input = bodeInput(circuit)
  if (!input) throw new Error('Add a square or sine source to drive the circuit for a Bode plot')
  const node = circuit.nodes.get(input.net)!
  const lines = circuit.lines.map((line) => (line.startsWith(`${input.element} `) ? `${input.element} ${node} 0 DC 0 AC 1` : line))
  return [...lines, `.ac dec ${BODE_POINTS_PER_DECADE} ${range.startHertz} ${range.stopHertz}`, '.end'].join('\n')
}

/**
 * The netlist that asks ngspice for the loop gain at each frequency of `range`, by Middlebrook's
 * voltage injection: the loop-break source drives 1 V between the net (x) and the broken pin (y),
 * and every other source holds still. The loop gain is then -V(x)/V(y); it is accurate when the
 * pin's side loads the net lightly, as a feedback resistor does an amplifier's output.
 */
export function loopGainNetlist(circuit: SpiceCircuit, range: BodeRange): string {
  const { loop } = circuit
  if (!loop) throw new Error('Choose where to break the loop to see its loop gain')
  const lines = circuit.lines.map((line) => (line.startsWith(`${loop.element} `) ? `${loop.element} ${loop.y} ${loop.x} DC 0 AC 1` : line))
  return [...lines, `.ac dec ${BODE_POINTS_PER_DECADE} ${range.startHertz} ${range.stopHertz}`, '.end'].join('\n')
}

export interface LoopGain {
  hertz: number[]
  decibels: number[]
  degrees: number[]
  /** Where the loop was broken. */
  at: LoopBreak
}

/** The loop gain from ngspice's answer to loopGainNetlist. Throws when a vector it should hold is missing. */
export function readLoopGain(circuit: SpiceCircuit, vectors: SpiceVector[]): LoopGain {
  const loop = circuit.loop!
  const byName = new Map(vectors.map((v) => [v.name.toLowerCase(), v.values]))
  const read = (name: string) => {
    const values = byName.get(name)
    if (!values || !values.every(isComplex)) throw new Error(`ngspice gave no frequency response for ${name}`)
    return values as { real: number; img: number }[]
  }
  const x = read(`v(${loop.x})`)
  const y = read(`v(${loop.y})`)
  // -x / y, as complex numbers.
  const gain = x.map((a, k) => {
    const b = y[k]
    const size = b.real * b.real + b.img * b.img
    return { real: -(a.real * b.real + a.img * b.img) / size, img: -(a.img * b.real - a.real * b.img) / size }
  })
  return {
    hertz: read('frequency').map((f) => f.real),
    decibels: gain.map(({ real, img }) => 20 * Math.log10(Math.hypot(real, img))),
    degrees: unwrapDegrees(gain.map(({ real, img }) => (Math.atan2(img, real) * 180) / Math.PI)),
    at: loop.at,
  }
}

export interface FrequencyResponse {
  hertz: number[]
  /** The input source's net, which is 0 dB and 0° throughout. */
  inputNet: string
  /** Each net's gain from the input, in dB, and its phase against the input, in degrees; ground nets are left out. */
  nets: Map<string, { decibels: number[]; degrees: number[] }>
}

/** Phases in degrees without the jumps of 360° that atan2 makes where the phase passes ±180°. */
export function unwrapDegrees(degrees: number[]): number[] {
  let turns = 0
  return degrees.map((value, k) => {
    if (k > 0) {
      const step = value + turns * 360 - (degrees[k - 1] + turns * 360)
      if (step > 180) turns--
      else if (step < -180) turns++
    }
    return value + turns * 360
  })
}

const isComplex = (value: unknown): value is { real: number; img: number } =>
  typeof value === 'object' && value !== null && typeof (value as { real: unknown }).real === 'number' && typeof (value as { img: unknown }).img === 'number'

/** The frequency response from ngspice's answer to bodeNetlist. Throws when a vector it should hold is missing. */
export function readFrequencyResponse(circuit: SpiceCircuit, vectors: SpiceVector[]): FrequencyResponse {
  const byName = new Map(vectors.map((v) => [v.name.toLowerCase(), v.values]))
  const read = (name: string) => {
    const values = byName.get(name)
    if (!values || !values.every(isComplex)) throw new Error(`ngspice gave no frequency response for ${name}`)
    return values as { real: number; img: number }[]
  }
  const nets = [...circuit.nodes].filter(([, node]) => node !== '0')
  return {
    hertz: read('frequency').map((f) => f.real),
    inputNet: bodeInput(circuit)!.net,
    nets: new Map(
      nets.map(([net, node]) => {
        const values = read(`v(${node})`)
        return [
          net,
          {
            decibels: values.map(({ real, img }) => 20 * Math.log10(Math.hypot(real, img))),
            degrees: unwrapDegrees(values.map(({ real, img }) => (Math.atan2(img, real) * 180) / Math.PI)),
          },
        ]
      }),
    ),
  }
}

/** One vector of ngspice's answer, e.g. "v(vout)" with one value per point. */
export interface SpiceVector {
  name: string
  values: unknown[]
}

export interface OperatingPoint {
  /** Volts on each net against ground. */
  volts: Map<string, number>
  /** What each DC source delivers, in amps; a wave source is at 0 V here. */
  dcSources: { net: string; volts: number; amps: number }[]
  /** What every source, DC or wave, delivers into its net, in amps, summed per net. */
  sourceAmps: Map<string, number>
  /** Collector and base current flow into their terminals; `pins` names the part's pin of each. */
  transistors: { ref: string; vbe: number; vce: number; ic: number; ib: number; pins?: TransistorPins }[]
}

/** The operating point from ngspice's answer to operatingPointNetlist. Throws when a value it should hold is missing. */
export function readOperatingPoint(circuit: SpiceCircuit, vectors: SpiceVector[]): OperatingPoint {
  const byName = new Map(vectors.map((v) => [v.name.toLowerCase(), v.values[0]]))
  const read = (name: string) => {
    const value = byName.get(name.toLowerCase())
    if (typeof value !== 'number') throw new Error(`ngspice gave no value for ${name}`)
    return value
  }
  const voltage = (node: string) => (node === '0' ? 0 : read(`v(${node})`))
  return {
    volts: new Map([...circuit.nodes].map(([net, node]) => [net, voltage(node)])),
    // ngspice counts current into the source's + terminal; what it delivers is the opposite.
    dcSources: circuit.sources.flatMap((s) => (s.shape === 'dc' ? [{ net: s.net, volts: s.volts, amps: -read(`i(${s.element})`) }] : [])),
    sourceAmps: circuit.sources.reduce((sum, s) => sum.set(s.net, (sum.get(s.net) ?? 0) - read(`i(${s.element})`)), new Map<string, number>()),
    transistors: circuit.transistors.map((t) => ({
      ref: t.ref,
      vbe: voltage(t.base) - voltage(t.emitter),
      vce: voltage(t.collector) - voltage(t.emitter),
      ic: read(`i(@${t.element}[ic])`),
      ib: read(`i(@${t.element}[ib])`),
      pins: t.pins,
    })),
  }
}
