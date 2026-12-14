// The simulation as an AI agent works with it: what is set up and what is missing, changes to the
// set-up, and runs whose answers are numbers rather than plots.

import { errorText } from '../errorText'
import { checkedSimulation } from '../documents/projectFormat'
import { isJsonObject } from '../model/netlist'
import { projectSchematicNets } from '../model/schematic'
import type { Project, Simulation } from '../model/types'
import { defaultAmplifierSetup } from '../simulation/amplifierTest'
import { runSpice } from '../simulation/ngspice'
import {
  bodeNetlist,
  DEFAULT_BODE_RANGE,
  loopGainNetlist,
  readLoopGain,
  operatingPointNetlist,
  readFrequencyResponse,
  readOperatingPoint,
  readTransient,
  spiceCircuit,
  transientNetlist,
  trimmersOf,
  valuesNeedingModels,
  waveSources,
} from '../simulation/spiceNetlist'
import { measure, measureBode, resample, stabilityMargins } from '../simulation/waveform'
import type { Args } from './agentCommands'

const NO_SIMULATION: Simulation = { sources: [], models: {} }

/** The schematic's nets: the schematic is what gets simulated, as in the editor. */
const schematicNetlist = (project: Project) => projectSchematicNets(project).netlist

/** The set-up, what the schematic needs from it, and why it cannot run yet. */
export function describeSimulation(project: Project) {
  const simulation = project.simulation ?? NO_SIMULATION
  const netlist = schematicNetlist(project)
  let problems: string[] = []
  try {
    spiceCircuit(netlist, project.definitions, simulation)
  } catch (e) {
    problems = errorText(e).split('\n')
  }
  return {
    simulation,
    needs: {
      models: [...valuesNeedingModels(netlist)].map(([value, refs]) => ({ value, refs, present: simulation.models[value] !== undefined })),
      trimmers: trimmersOf(netlist, project.definitions).map((t) => ({ ref: t.ref, value: t.value, position: simulation.trimmers?.[t.ref] ?? null })),
    },
    problems,
  }
}

/**
 * The simulation with the agent's changes: `sources` replaces the list; `models` and `trimmers` are
 * merged by key, where null removes one; `bode` replaces the sweep, or null goes back to the default;
 * `loopBreak` replaces where the loop is broken, or null takes the break out; `amplifier` changes the
 * amplifier test's set-up (the one found when none is stored) field by field, its `targets` merged by
 * key, where null or empty text removes one; null goes back to the set-up found.
 * Checked as a project file's simulation is.
 */
export function changedSimulation(project: Project, args: Args): Simulation {
  const current = project.simulation ?? NO_SIMULATION
  const merged = (base: Record<string, unknown>, changes: unknown, name: string) => {
    if (changes === undefined) return base
    if (!isJsonObject(changes)) throw new Error(`"${name}" must be an object`)
    const next = { ...base }
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) delete next[key]
      else next[key] = value
    }
    return next
  }
  const next = {
    sources: args.sources ?? current.sources,
    models: merged(current.models, args.models, 'models'),
    trimmers: merged(current.trimmers ?? {}, args.trimmers, 'trimmers'),
    bode: args.bode === undefined ? current.bode : (args.bode ?? undefined),
    loopBreak: args.loopBreak === undefined ? current.loopBreak : (args.loopBreak ?? undefined),
    transient: current.transient,
    amplifier: args.amplifier === undefined ? current.amplifier : args.amplifier === null ? undefined : changedAmplifier(),
  }
  return checkedSimulation(next)!

  function changedAmplifier() {
    if (!isJsonObject(args.amplifier)) throw new Error('"amplifier" must be an object')
    const { targets, ...fields } = args.amplifier
    const base = current.amplifier ?? defaultAmplifierSetup(schematicNetlist(project))
    const kept = targets === null ? {} : merged({ ...(base?.targets ?? {}) }, targets, 'amplifier.targets')
    const nextTargets = Object.fromEntries(Object.entries(kept).filter(([, text]) => typeof text !== 'string' || text.trim()))
    return { ...merged({ ...base }, fields, 'amplifier'), targets: nextTargets }
  }
}

/** Samples of a transient waveform an agent gets at most: enough to see a shape, not a flood. */
const MAX_SAMPLES = 1000

/** Runs the operating point, a transient or a Bode plot of the schematic and answers with numbers. */
export async function runSimulation(project: Project, args: Args) {
  const analysis = args.analysis
  if (analysis !== 'operating_point' && analysis !== 'transient' && analysis !== 'bode') {
    throw new Error('"analysis" must be "operating_point", "transient" or "bode"')
  }
  const simulation = project.simulation ?? NO_SIMULATION
  const circuit = spiceCircuit(schematicNetlist(project), project.definitions, simulation)

  if (analysis === 'operating_point') {
    const { vectors, warnings } = await runSpice(operatingPointNetlist(circuit))
    const point = readOperatingPoint(circuit, vectors)
    return { volts: Object.fromEntries(point.volts), sources: point.dcSources, transistors: point.transistors, warnings }
  }

  const hasWave = waveSources(circuit.sources).length > 0
  if (analysis === 'transient' && !hasWave && !simulation.transient) throw new Error('A transient needs a square or sine source, or a time range')
  if (analysis === 'bode' && !hasWave && !circuit.loop) throw new Error('A Bode plot needs a square or sine source, or a loopBreak for the loop gain')
  const wantedOf = (all: string[]) => {
    const wanted = args.nets === undefined ? all : (args.nets as unknown[]).map(String)
    const unknown = wanted.filter((net) => !all.includes(net))
    if (unknown.length) throw new Error(`No such net: ${unknown.join(', ')}. Nets: ${all.join(', ')}`)
    return wanted
  }
  const samples = args.samples === undefined ? 0 : Number(args.samples)
  if (!Number.isInteger(samples) || samples < 0 || samples > MAX_SAMPLES) throw new Error(`"samples" must be a whole number from 0 to ${MAX_SAMPLES}`)

  if (analysis === 'bode') {
    const range = simulation.bode ?? DEFAULT_BODE_RANGE
    const warnings = new Set<string>()
    // Samples evenly spaced on the logarithmic frequency axis, as the plot shows them.
    const sampled = (hertz: number[], decibels: number[], degrees: number[]) => {
      if (!samples) return {}
      const logHertz = hertz.map(Math.log10)
      return { decibels: resample(logHertz, decibels, samples).values, degrees: resample(logHertz, degrees, samples).values }
    }
    let answer: Record<string, unknown> = {}
    // Both sweeps take the same frequencies.
    let hertz: number[] = []
    if (hasWave) {
      const run = await runSpice(bodeNetlist(circuit, range))
      run.warnings.forEach((w) => warnings.add(w))
      const response = readFrequencyResponse(circuit, run.vectors)
      hertz = response.hertz
      const nets = wantedOf([...response.nets.keys()]).map((net) => {
        const { decibels, degrees } = response.nets.get(net)!
        return { net, ...measureBode(response.hertz, decibels), ...sampled(response.hertz, decibels, degrees) }
      })
      answer = { input: response.inputNet, nets }
    }
    if (circuit.loop) {
      const run = await runSpice(loopGainNetlist(circuit, range))
      run.warnings.forEach((w) => warnings.add(w))
      const loop = readLoopGain(circuit, run.vectors)
      hertz = loop.hertz
      answer.loopGain = { at: loop.at, ...stabilityMargins(loop.hertz, loop.decibels, loop.degrees), ...sampled(loop.hertz, loop.decibels, loop.degrees) }
    }
    const logHertz = hertz.map(Math.log10)
    return {
      ...answer,
      ...(samples ? { sampleHertz: resample(logHertz, logHertz, samples).values.map((l) => 10 ** l) } : {}),
      warnings: [...warnings],
    }
  }

  const { vectors, warnings } = await runSpice(transientNetlist(circuit, simulation.transient))
  const trace = readTransient(circuit, vectors)
  const wanted = wantedOf([...trace.volts.keys()])
  const nets = wanted.map((net) => {
    const volts = trace.volts.get(net)!
    return { net, ...measure(trace.time, volts), ...(samples ? { samples: resample(trace.time, volts, samples).values } : {}) }
  })
  return {
    seconds: trace.time[trace.time.length - 1],
    ...(samples ? { sampleTimes: resample(trace.time, trace.time, samples).values } : {}),
    nets,
    warnings,
  }
}
