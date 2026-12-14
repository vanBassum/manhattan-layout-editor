import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { errorText } from '../errorText'
import { isGroundNet, naturalCompare } from '../model/netlist'
import type { AmplifierSetup, BodeRange, BuiltNetlist, ComponentDefinition, NetComponent, Netlist, Schematic, Simulation, Source, TransientRange } from '../model/types'
import type { SchematicNets } from '../model/schematic'
import { runSpice } from '../simulation/ngspice'
import { defaultAmplifierSetup, runAmplifierTest, type AmplifierReport } from '../simulation/amplifierTest'
import { AmplifierSetupFields, AmplifierTestScreen } from './amplifier/AmplifierTestScreen'
import {
  bodeNetlist,
  loopGainNetlist,
  readLoopGain,
  DEFAULT_BODE_RANGE,
  operatingPointNetlist,
  partValue,
  readFrequencyResponse,
  readOperatingPoint,
  readTransient,
  spiceCircuit,
  transientNetlist,
  trimmersOf,
  valuesNeedingModels,
  waveSources,
  type OperatingPoint,
  type SpiceCircuit,
  type Transient,
} from '../simulation/spiceNetlist'
import { HelpHint } from './HelpHint'
import { Icon } from './icons'
import { NumberField, Section, TextField } from './panels'
import { formatQuantity } from './quantity'
import { ANALYSES, analysisKind, bodeScreen, transientScreen, type AnalysisId, type BodeOutcome, type Screen } from './instrument/analyses'
import type { ChannelSource } from './instrument/channels'
import { Instrument, NEW_INSTRUMENT, type InstrumentState } from './instrument/Instrument'
import type { SchematicLayers } from './layers'
import { OperatingPointView } from './schematic/OperatingPointView'
import { referencesFor, runsOf, withOpenTabsOnly, withRun, type Reference, type RunStore } from './simulationRuns'

type Analysis = AnalysisId

const labelOf = (analysis: Analysis) => analysisKind(analysis).label

type Outcome =
  | { point: OperatingPoint; warnings: string[] }
  | { trace: Transient; sourceNet: string | undefined; warnings: string[] }
  | { bode: BodeOutcome; warnings: string[] }
  | { amplifier: AmplifierReport; warnings: string[] }
  | { error: string }

/** What a run gave, with the netlist it ran, so the panel can tell when the schematic has changed since. */
type Run = {
  analysis: Analysis
  netlist: string
  milliseconds: number
  /** The circuit's output net when it ran: another circuit's output may have another name, and is still compared with it. */
  output?: string
} & Outcome

/** A failed run has nothing to compare with. */
const comparable = (run: Run) => !('error' in run)

/** The netlists a Bode plot runs: the response to its wave source, if it has one, and the loop gain, if the loop is broken. */
function bodeNetlists(circuit: SpiceCircuit, bode: BodeRange): { response?: string; loop?: string } {
  return {
    ...(waveSources(circuit.sources).length ? { response: bodeNetlist(circuit, bode) } : {}),
    ...(circuit.loop ? { loop: loopGainNetlist(circuit, bode) } : {}),
  }
}

/**
 * The netlist `analysis` runs for the circuit as it is now, both of a Bode plot's in one text;
 * undefined for a transient with neither a wave source nor a time range, or a Bode plot with neither a wave source nor a broken loop.
 */
function netlistFor(
  analysis: Analysis,
  circuit: SpiceCircuit,
  bode: BodeRange,
  transient: TransientRange | undefined,
  amplifier: AmplifierSetup | undefined,
): string | undefined {
  if (analysis === 'operating point') return operatingPointNetlist(circuit)
  // The amplifier test runs many netlists: the circuit and its set-up stand for them all.
  // Targets only judge what was measured: changing one does not make the run outdated.
  if (analysis === 'amplifier test') return amplifier && `${operatingPointNetlist(circuit)}\n* amplifier test ${JSON.stringify({ ...amplifier, targets: undefined })}`
  if (analysis === 'transient') return waveSources(circuit.sources).length || transient ? transientNetlist(circuit, transient) : undefined
  const texts = Object.values(bodeNetlists(circuit, bode))
  return texts.length ? texts.join('\n\n') : undefined
}

/** The source as `shape`; a new wave starts at 1 kHz, a new square's edges at 1% of its period. */
function withShape(source: Source, shape: Source['shape']): Source {
  const { net, volts } = source
  if (shape === 'dc') return { net, shape, volts }
  const hertz = source.shape === 'dc' ? 1e3 : source.hertz
  if (shape === 'sine') return { net, shape, volts, hertz }
  return { net, shape, volts, hertz, edgeSeconds: source.shape === 'square' ? source.edgeSeconds : 1 / hertz / 100 }
}

/** The simulation's state, shared by its sidebar (set-up and Run) and its pane (results). */
export interface SimulationSession {
  /** The project tab the runs belong to. */
  projectId: string
  tab: Analysis
  setTab: (tab: Analysis) => void
  /** The circuit as it stands, or why it cannot be simulated. */
  circuit: { circuit: SpiceCircuit } | { problems: string[] }
  /** The last run of each analysis. */
  runs: Partial<Record<Analysis, Run>>
  /** What the last run of the tab shown can be laid over: its previous run, or another project tab's last run. */
  references: Reference<Run>[]
  /** The reference laid over the tab shown, if any. */
  reference: Reference<Run> | undefined
  compareWith: (key: string | undefined) => void
  running: boolean
  /** Whether the tab shown can run now. */
  canRun: boolean
  runTab: () => void
  /** The circuit's output net: the amplifier test's, else the net its load resistor is on. */
  output: string | undefined
  /** How the amplifier test measures the circuit: as set, else as found; missing when no load is found. */
  amplifier: AmplifierSetup | undefined
  /** While the amplifier test runs: the measurement it is on, and how many are done of how many. */
  progress: { label: string; done: number; total: number } | undefined
  /** The netlist `analysis` would run now; a run of another netlist is out of date. */
  currentNetlist: (analysis: Analysis) => string | undefined
  /**
   * Runs the operating point unless it already ran (or failed) for the circuit as it is now, or is
   * running; returns why it cannot when the circuit has problems.
   */
  ensureOperatingPoint: () => string[] | undefined
}

/**
 * Runs analyses of the schematic and keeps the last run of each, and the one before it. Runs belong to
 * the project tab they ran in, `projectId`, and stay while that tab is open: switching back to a tab
 * shows its runs again. `tabs` are the open tabs, whose runs can be compared with.
 */
export function useSimulation(
  netlist: Netlist,
  definitions: Record<string, ComponentDefinition> | undefined,
  simulation: Simulation,
  projectId: string,
  tabs: { id: string; name: string }[],
): SimulationSession {
  const [tab, setTab] = useState<Analysis>('operating point')
  const [store, setStore] = useState<RunStore<Analysis, Run>>({})
  // Per analysis, the key of the reference laid over it.
  const [compare, setCompare] = useState<Partial<Record<Analysis, string>>>({})
  const [running, setRunning] = useState(false)
  const runs = runsOf(store, projectId).latest
  const openIds = tabs.map((t) => t.id).join('\n')
  // A closed tab's runs go with it.
  useEffect(() => setStore((previous) => withOpenTabsOnly(previous, openIds.split('\n'))), [openIds])
  const references = runs[tab] ? referencesFor(store, projectId, tab, tabs, comparable) : []

  // The circuit as it stands; its problems are shown before anything runs.
  const circuit = useMemo((): SimulationSession['circuit'] => {
    try {
      return { circuit: spiceCircuit(netlist, definitions, simulation) }
    } catch (e) {
      return { problems: errorText(e).split('\n') }
    }
  }, [netlist, definitions, simulation])

  const bode = simulation.bode ?? DEFAULT_BODE_RANGE
  const amplifier = useMemo(() => simulation.amplifier ?? defaultAmplifierSetup(netlist), [simulation.amplifier, netlist])
  const output = amplifier?.output
  const [progress, setProgress] = useState<SimulationSession['progress']>()
  const runAnalysis = async (analysis: Analysis, built: SpiceCircuit) => {
    const text = netlistFor(analysis, built, bode, simulation.transient, amplifier)
    if (text === undefined) return
    setRunning(true)
    const started = performance.now()
    let outcome: Outcome
    try {
      if (analysis === 'amplifier test') {
        // Each run may take a while: a slow distortion sweep is still a few seconds.
        const report = await runAmplifierTest(built, amplifier!, (text) => runSpice(text, 30_000), (label, done, total) => setProgress({ label, done, total }))
        outcome = { amplifier: report, warnings: [] }
      } else if (analysis === 'bode plot') {
        // ngspice holds one netlist at a time: the two sweeps run one after the other.
        const texts = bodeNetlists(built, bode)
        const response = texts.response === undefined ? undefined : await runSpice(texts.response)
        const loop = texts.loop === undefined ? undefined : await runSpice(texts.loop)
        outcome = {
          bode: {
            ...(response ? { response: readFrequencyResponse(built, response.vectors) } : {}),
            ...(loop ? { loop: readLoopGain(built, loop.vectors) } : {}),
          },
          warnings: [...new Set([...(response?.warnings ?? []), ...(loop?.warnings ?? [])])],
        }
      } else {
        const { vectors, warnings } = await runSpice(text)
        outcome =
          analysis === 'operating point'
            ? { point: readOperatingPoint(built, vectors), warnings }
            : { trace: readTransient(built, vectors), sourceNet: waveSources(built.sources)[0]?.net, warnings }
      }
    } catch (e) {
      outcome = { error: errorText(e) }
    }
    const run: Run = { analysis, netlist: text, milliseconds: performance.now() - started, ...(output ? { output } : {}), ...outcome }
    setStore((previous) => withRun(previous, projectId, analysis, run, comparable))
    setProgress(undefined)
    setRunning(false)
  }

  const currentNetlist = (analysis: Analysis) => ('problems' in circuit ? undefined : netlistFor(analysis, circuit.circuit, bode, simulation.transient, amplifier))
  const canRun = currentNetlist(tab) !== undefined
  const lastPoint = runs['operating point']
  return {
    output,
    amplifier,
    progress,
    projectId,
    tab,
    setTab,
    circuit,
    runs,
    references,
    reference: references.find((r) => r.key === compare[tab]),
    compareWith: (key) => setCompare({ ...compare, [tab]: key }),
    running,
    canRun,
    runTab: () => {
      if (!('problems' in circuit)) runAnalysis(tab, circuit.circuit)
    },
    currentNetlist,
    ensureOperatingPoint: () => {
      if ('problems' in circuit) return circuit.problems
      if (!running && lastPoint?.netlist !== operatingPointNetlist(circuit.circuit)) runAnalysis('operating point', circuit.circuit)
      return undefined
    },
  }
}

interface SimulationSidebarProps {
  session: SimulationSession
  /** With the schematic's nets: the schematic is what gets simulated. */
  netlist: Netlist
  definitions: Record<string, ComponentDefinition> | undefined
  simulation: Simulation
  onChange: (simulation: Simulation) => void
}

/**
 * The simulation's settings, beside the instrument: the analysis shown with its parameters and Run,
 * then the sources, the trimmers' positions, the models the semiconductors need and the last run's log.
 */
export function SimulationSidebar({ session, netlist, definitions, simulation, onChange }: SimulationSidebarProps) {
  const nets = useMemo(
    () => [...new Set(netlist.components.flatMap((c) => c.pins.map((p) => p.net)))].filter((n) => n && !isGroundNet(n)).sort(naturalCompare),
    [netlist],
  )
  const { sources } = simulation
  const changeSources = (next: Source[]) => onChange({ ...simulation, sources: next })
  const undrivenNet = nets.find((n) => !sources.some((s) => s.net === n))
  const { tab, circuit, running, canRun } = session
  const run = session.runs[tab]

  return (
    <>
      <Section title={labelOf(tab)}>
        <div className="simulation-run">
          {'problems' in circuit && (
            <ul className="check-list">
              {circuit.problems.map((problem) => (
                <li key={problem} className="warn">{problem}</li>
              ))}
            </ul>
          )}
          {tab === 'transient' && <TransientRangeFields simulation={simulation} onChange={onChange} />}
          {tab === 'transient' && !('problems' in circuit) && !canRun && <p className="warn">Give a source a square or sine wave, or set how long to run.</p>}
          {tab === 'bode plot' && (
            <>
              <BodeRangeFields simulation={simulation} onChange={onChange} />
              <LoopBreakField netlist={netlist} simulation={simulation} onChange={onChange} />
            </>
          )}
          {tab === 'amplifier test' && (
            <>
              <AmplifierSetupFields netlist={netlist} setup={session.amplifier} simulation={simulation} onChange={onChange} />
              <LoopBreakField netlist={netlist} simulation={simulation} onChange={onChange} />
            </>
          )}
          {tab === 'bode plot' && !('problems' in circuit) && !canRun && (
            <p className="warn">Give a source a square or sine wave, or break the loop, to run a Bode plot.</p>
          )}
          <RunButton session={session} wide />
        </div>
      </Section>
      <Section
        title={`Sources (${sources.length})`}
        help={{
          title: 'Sources',
          icon: 'bolt',
          text: 'Voltages on nets against ground: DC to power the circuit, a square or sine wave as its input. The slowest wave sets a transient\'s length and is the Bode plot\'s input.',
        }}
        action={
          <button
            className="section-action"
            disabled={!undrivenNet}
            title={undrivenNet ? 'Add a 12 V DC source' : 'Every net already has a source'}
            onClick={() => undrivenNet && changeSources([...sources, { net: undrivenNet, shape: 'dc', volts: 12 }])}
          >
            <Icon name="plus" />Add
          </button>
        }
      >
        <div className="source-list">
          {sources.map((source, k) => (
            <SourceCard
              key={k}
              nets={nets}
              source={source}
              onChange={(changed) => changeSources(sources.map((s, i) => (i === k ? changed : s)))}
              onRemove={() => changeSources(sources.filter((_, i) => i !== k))}
            />
          ))}
          {sources.length === 0 && <p className="muted">No sources yet: add one to power the circuit.</p>}
        </div>
      </Section>
      <Trimmers trimmers={trimmersOf(netlist, definitions)} simulation={simulation} onChange={onChange} />
      <Models netlist={netlist} simulation={simulation} onChange={onChange} />
      {run && (
        <Section title="Log" initiallyOpen={'error' in run}>
          <SimulationLog run={run} />
        </Section>
      )}
      {running && <span className="sr-only" role="status">Running</span>}
    </>
  )
}

/** Runs the analysis shown; it says so while it runs. */
function RunButton({ session, wide = false }: { session: SimulationSession; wide?: boolean }) {
  const { tab, running, canRun } = session
  return (
    <button className={wide ? 'run-button' : 'toolbar-button run'} disabled={running || !canRun} onClick={session.runTab} title={`Run the ${tab}`}>
      <Icon name="play" />
      {running ? 'Running…' : wide ? `Run ${tab}` : 'Run'}
    </button>
  )
}

/** The net an output most likely is: one called out, else the first that is not `besides`. */
const likelyOutput = (nets: string[], besides: string | undefined) => nets.find((net) => net !== besides && /out/i.test(net)) ?? nets.find((net) => net !== besides)

/** The screen a run puts on the instrument; none for an operating point or a failed run. */
function screenOf(run: Run | undefined): Screen | undefined {
  if (!run) return undefined
  if ('trace' in run) return transientScreen(run.trace)
  if ('bode' in run) return bodeScreen(run.bode)
  return undefined
}

/**
 * The simulation's pane, as bench equipment: the analysis picked at the top left, an instrument for
 * it (an oscilloscope for the transient, a network analyser for the Bode plot, a meter for the
 * operating point), each remembering its channels and view per analysis and per project tab.
 */
export function SimulationResults({
  session,
  drawing,
  simulation,
  onChange,
}: {
  session: SimulationSession
  drawing: SchematicDrawing
  simulation: Simulation
  onChange: (simulation: Simulation) => void
}) {
  const { tab, setTab, runs, references, reference, circuit, projectId } = session
  const run = runs[tab]
  const kind = analysisKind(tab)
  const [instruments, setInstruments] = useState<Record<string, InstrumentState>>({})
  const key = `${projectId}\n${tab}`
  const screen = screenOf(run)
  const referenceScreen = reference && screenOf(reference.run)

  // What the channels can show: the run's signals, or before a run the circuit's nets (and the loop gain, where the loop is broken).
  const built = 'circuit' in circuit ? circuit.circuit : undefined
  const input = built ? waveSources(built.sources)[0]?.net : undefined
  const nets = built ? [...built.nodes].filter(([, node]) => node !== '0').map(([net]) => net).sort(naturalCompare) : []
  const sources: ChannelSource[] = screen
    ? screen.signals.map((s) => s.source)
    : [
        ...nets.filter((net) => tab !== 'bode plot' || net !== input).map((net): ChannelSource => ({ kind: 'net', net })),
        ...(tab === 'bode plot' && built?.loop ? [{ kind: 'loop' } as const] : []),
      ]
  const outdated = run !== undefined && session.currentNetlist(run.analysis) !== run.netlist

  const leading = (
    <>
      <label className="toolbar-field">
        Analysis
        <select className="analysis-select" value={tab} onChange={(e) => setTab(e.target.value as Analysis)}>
          {ANALYSES.map((a) => (
            <option key={a.id} value={a.id}>{a.label}</option>
          ))}
        </select>
      </label>
      {run && tab !== 'operating point' && references.length > 0 && (
        <label className="toolbar-field">
          <HelpHint help={{ title: 'Compare', text: "Lays another run over this one, dashed: the run before this one, or another analysis' run." }}>Compare</HelpHint>
          <select value={reference?.key ?? ''} onChange={(e) => session.compareWith(e.target.value || undefined)}>
            <option value="">nothing</option>
            {references.map((r) => (
              <option key={r.key} value={r.key}>{r.label}</option>
            ))}
          </select>
        </label>
      )}
    </>
  )
  const trailing = (
    <>
      {outdated && <span className="toolbar-badge warn" title="Run again to see the circuit as it is now">Circuit changed</span>}
      {run && 'error' in run && <span className="toolbar-badge error" title={run.error}>Run failed: see the log</span>}
      <RunButton session={session} />
    </>
  )

  if (tab === 'amplifier test')
    return (
      <AmplifierTestScreen
        run={run && 'amplifier' in run ? run.amplifier : undefined}
        reference={reference && 'amplifier' in reference.run ? { label: reference.label, report: reference.run.amplifier } : undefined}
        progress={session.progress}
        targets={session.amplifier?.targets ?? {}}
        onTargets={(targets) => session.amplifier && onChange({ ...simulation, amplifier: { ...session.amplifier, targets } })}
        leading={leading}
        trailing={trailing}
      />
    )
  if (!kind.axis) return <OperatingPointScreen session={session} drawing={drawing} leading={leading} trailing={trailing} />
  return (
    <Instrument
      key={key}
      kind={kind}
      screen={screen}
      reference={referenceScreen && { label: reference!.label, screen: referenceScreen, output: reference!.run.output }}
      output={run?.output ?? session.output}
      sources={sources}
      hints={{ input, output: session.output && nets.includes(session.output) ? session.output : likelyOutput(nets, input) }}
      state={instruments[key] ?? NEW_INSTRUMENT}
      onChange={(state) => setInstruments((all) => ({ ...all, [key]: state }))}
      leading={leading}
      trailing={trailing}
      emptyText={`Press Run to see the ${tab} here.`}
    />
  )
}

/** The schematic as the operating point is drawn on it. */
interface SchematicDrawing {
  netlist: BuiltNetlist
  schematic: Schematic
  nets: SchematicNets
  layers: SchematicLayers
  gridLinesPerMajor: number
}

/**
 * The operating point, drawn on the schematic: each net's voltage and the current along its wires,
 * or as a table. Once it ran, it runs again whenever the circuit changes.
 */
function OperatingPointScreen({ session, drawing, leading, trailing }: { session: SimulationSession; drawing: SchematicDrawing; leading: ReactNode; trailing: ReactNode }) {
  const run = session.runs['operating point']
  const point = run && 'point' in run ? run.point : undefined
  const [show, setShow] = useState({ volts: true, amps: true, table: false })
  const [fitRequest, setFitRequest] = useState(1)
  const ensure = useRef(session.ensureOperatingPoint)
  ensure.current = session.ensureOperatingPoint
  const hasRun = run !== undefined
  useEffect(() => {
    if (hasRun) ensure.current()
  }, [hasRun, session.circuit, session.running])
  const toggle = (key: keyof typeof show, label: string, help: string) => (
    <button className={show[key] ? 'toolbar-button active' : 'toolbar-button'} aria-pressed={show[key]} title={help} onClick={() => setShow({ ...show, [key]: !show[key] })}>
      {label}
    </button>
  )
  return (
    <div className="instrument">
      <div className="instrument-toolbar">
        {leading}
        <span className="toolbar-separator" />
        {!show.table && (
          <>
            <button className="toolbar-button" title="Fit the schematic in view" onClick={() => setFitRequest((n) => n + 1)}>
              <Icon name="fit" />
              Fit
            </button>
            {toggle('volts', 'Voltages', "Each net's DC voltage beside its longest wire")}
            {toggle('amps', 'Currents', 'An arrow on every wire the way its current flows, and how much; resting the pointer on a wire shows its net\'s anyway')}
          </>
        )}
        {toggle('table', 'Table', 'The voltages, sources and transistors as a table instead of on the schematic')}
        <HelpHint
          help={{
            title: 'Operating point',
            icon: 'wave',
            text: 'The DC voltages and currents with every source at its DC value. Rest the pointer on a wire for its net, or on a part for its readings; a click keeps them open in a window. Drag to pan, scroll to zoom.',
          }}
        />
        <span className="toolbar-spacer" />
        {trailing}
      </div>
      {show.table ? (
        <div className="instrument-meter">{point ? <OperatingPointResult point={point} /> : <p className="muted">Press Run to see the operating point here.</p>}</div>
      ) : (
        <div className="operating-point-screen">
          <OperatingPointView {...drawing} point={point} show={show} fitRequest={fitRequest} />
        </div>
      )}
    </div>
  )
}

/** How long a transient runs and its largest time step; empty for the default, five periods of the slowest source. */
function TransientRangeFields({ simulation, onChange }: { simulation: Simulation; onChange: (simulation: Simulation) => void }) {
  const range = simulation.transient
  const set = (stopSeconds: number | undefined, stepSeconds: number | undefined) =>
    onChange({ ...simulation, transient: stopSeconds === undefined ? undefined : { stopSeconds, ...(stepSeconds === undefined ? {} : { stepSeconds }) } })
  const seconds = (text: string) => {
    const value = partValue(text.replace(/s$/i, '').trim())
    return value !== undefined && value > 0 ? value : undefined
  }
  return (
    <div className="range-fields">
      <label>
        <HelpHint
          help={{
            title: 'Stop time',
            icon: 'wave',
            text: 'How long the transient runs. Left empty, it runs five periods of the slowest wave source.',
          }}
        >
          Stop
        </HelpHint>
        <TextField
          value={range ? formatQuantity(range.stopSeconds, 's') : ''}
          label="Stop time"
          placeholder="5 periods"
          onCommit={(text) => set(text.trim() ? seconds(text) ?? range?.stopSeconds : undefined, range?.stepSeconds)}
        />
      </label>
      <label>
        <HelpHint
          help={{
            title: 'Largest time step',
            text: 'The longest step the simulator may take; smaller shows fast edges and ringing better but runs longer. Left empty, it follows from the fastest wave source. Needs a stop time.',
          }}
        >
          Max step
        </HelpHint>
        <TextField
          value={range?.stepSeconds ? formatQuantity(range.stepSeconds, 's') : ''}
          label="Largest time step"
          placeholder="auto"
          onCommit={(text) => range && set(range.stopSeconds, text.trim() ? seconds(text) : undefined)}
        />
      </label>
    </div>
  )
}

function NetSelect({ nets, value, label, onChange }: { nets: string[]; value: string; label: string; onChange: (net: string) => void }) {
  return (
    <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value)}>
      {/* A net the schematic no longer has stays listed, so it can be seen and changed. */}
      {!nets.includes(value) && <option value={value}>{value}</option>}
      {nets.map((net) => (
        <option key={net} value={net}>{net}</option>
      ))}
    </select>
  )
}

interface SourceCardProps {
  nets: string[]
  source: Source
  onChange: (source: Source) => void
  onRemove: () => void
}

/** A value with a prefix, typed as e.g. "1M", "1 MHz" or "10n"; text that is no positive value is ignored. */
function QuantityField({ value, unit, label, onCommit }: { value: number; unit: string; label: string; onCommit: (value: number) => void }) {
  return (
    <TextField
      value={formatQuantity(value, unit)}
      label={label}
      placeholder={`e.g. 1k${unit}`}
      onCommit={(text) => {
        const parsed = partValue(text)
        if (parsed !== undefined && parsed > 0) onCommit(parsed)
      }}
    />
  )
}

/**
 * The frequencies a Bode plot sweeps, each typed as e.g. "10", "20k" or "1 MHz". The input is the
 * slowest wave source, as for a transient.
 */
function BodeRangeFields({ simulation, onChange }: { simulation: Simulation; onChange: (simulation: Simulation) => void }) {
  const range = simulation.bode ?? DEFAULT_BODE_RANGE
  const change = (next: BodeRange) => next.startHertz < next.stopHertz && onChange({ ...simulation, bode: next })
  return (
    <div className="source-card-fields">
      <label>
        <span className="field-label">From</span>
        <QuantityField value={range.startHertz} unit="Hz" label="Sweep from" onCommit={(startHertz) => change({ ...range, startHertz })} />
      </label>
      <label>
        <span className="field-label">To</span>
        <QuantityField value={range.stopHertz} unit="Hz" label="Sweep to" onCommit={(stopHertz) => change({ ...range, stopHertz })} />
      </label>
    </div>
  )
}

/**
 * Where a Bode plot breaks the loop to measure its loop gain: any part's pin, listed with its net.
 * The whole loop must pass through it; the input transistor's base that the feedback drives is the
 * usual place.
 */
function LoopBreakField({ netlist, simulation, onChange }: { netlist: Netlist; simulation: Simulation; onChange: (simulation: Simulation) => void }) {
  const pins = [...netlist.components]
    .sort((a, b) => naturalCompare(a.ref, b.ref))
    .flatMap((c) => c.pins.filter((p) => p.net && !isGroundNet(p.net)).map((p) => ({ key: `${c.ref}\u0000${p.number}`, ref: c.ref, pin: p.number, net: p.net })))
  const current = simulation.loopBreak
  const value = current ? `${current.ref}\u0000${current.pin}` : ''
  const change = (key: string) => {
    const { loopBreak: _old, ...rest } = simulation
    const chosen = pins.find((p) => p.key === key)
    onChange(chosen ? { ...rest, loopBreak: { ref: chosen.ref, pin: chosen.pin } } : rest)
  }
  return (
    <label className="loop-break">
      <span className="field-label">
        <HelpHint
          help={{
            title: 'Loop gain',
            icon: 'wave',
            text: 'The plot breaks the feedback loop at this pin and measures the gain around it, with its gain and phase margins. Pick a pin the whole loop passes through, e.g. the base of the input transistor the feedback drives. A circuit without feedback, such as a follower, has no loop: then the amplifier test leaves out the loop gain and the margins.',
          }}
        >
          Break the loop at
        </HelpHint>
      </span>
      <select value={value} aria-label="Break the loop at" onChange={(e) => change(e.target.value)}>
        <option value="">No feedback loop</option>
        {current && !pins.some((p) => p.key === value) && <option value={value}>{current.ref} pin {current.pin} (gone)</option>}
        {pins.map((p) => (
          <option key={p.key} value={p.key}>
            {p.ref} pin {p.pin} ({p.net})
          </option>
        ))}
      </select>
    </label>
  )
}

/** One source as a card: its net and shape on top, then its voltage and, for a wave, its frequency and edges. */
function SourceCard({ nets, source, onChange, onRemove }: SourceCardProps) {
  return (
    <div className="source-card">
      <div className="source-card-head">
        <Icon name={source.shape === 'dc' ? 'bolt' : 'wave'} />
        <NetSelect nets={nets} value={source.net} label="Source net" onChange={(net) => onChange({ ...source, net })} />
        <select
          className="shape-chip"
          value={source.shape}
          aria-label="Shape"
          onChange={(e) => onChange(withShape(source, e.target.value as Source['shape']))}
        >
          <option value="dc">DC</option>
          <option value="square">Square</option>
          <option value="sine">Sine</option>
        </select>
        <button className="icon-button" title="Remove source" aria-label="Remove source" onClick={onRemove}>
          ×
        </button>
      </div>
      <div className="source-card-fields">
        <label>
          <span className="field-label">{source.shape === 'dc' ? 'Voltage' : 'Amplitude'}</span>
          <NumberField
            label={source.shape === 'dc' ? 'Voltage' : 'Amplitude'}
            value={source.volts}
            unit={source.shape === 'dc' ? 'V' : 'Vpk'}
            step={source.shape === 'dc' ? 0.5 : 0.1}
            onCommit={(volts) => onChange({ ...source, volts })}
          />
        </label>
        {source.shape !== 'dc' && (
          <label>
            <span className="field-label">Frequency</span>
            <QuantityField value={source.hertz} unit="Hz" label="Frequency" onCommit={(hertz) => onChange({ ...source, hertz })} />
          </label>
        )}
        {source.shape === 'square' && (
          <label>
            <span className="field-label">Rise/fall time</span>
            <QuantityField value={source.edgeSeconds} unit="s" label="Rise/fall time" onCommit={(edgeSeconds) => onChange({ ...source, edgeSeconds })} />
          </label>
        )}
      </div>
    </div>
  )
}

interface TrimmersProps {
  trimmers: NetComponent[]
  simulation: Simulation
  onChange: (simulation: Simulation) => void
}

/** Each trimmer's wiper position, set with a slider. */
function Trimmers({ trimmers, simulation, onChange }: TrimmersProps) {
  if (trimmers.length === 0) return null
  const setPosition = (ref: string, position: number) => onChange({ ...simulation, trimmers: { ...simulation.trimmers, [ref]: position } })
  return (
    <Section
      title={`Trimmers (${trimmers.length})`}
      help={{ title: 'Trimmers', text: "Where each trimmer's wiper stands, from one end to the other, for every analysis." }}
    >
      <ul className="trimmer-list">
        {trimmers.map((trimmer) => (
          <TrimmerRow key={trimmer.ref} trimmer={trimmer} position={simulation.trimmers?.[trimmer.ref]} onCommit={(p) => setPosition(trimmer.ref, p)} />
        ))}
      </ul>
    </Section>
  )
}

/**
 * One trimmer: its ref and value, and a slider from pin 1 (0%) to the far end (100%). The position
 * is kept when the slider is let go, so a slide is one undo step and one run.
 */
function TrimmerRow({ trimmer, position, onCommit }: { trimmer: NetComponent; position: number | undefined; onCommit: (position: number) => void }) {
  const [draft, setDraft] = useState<number | undefined>(position)
  useEffect(() => setDraft(position), [position])
  const commit = () => draft !== undefined && draft !== position && onCommit(draft)
  return (
    <li className="trimmer-row">
      <span>
        <strong>{trimmer.ref}</strong> <span className="muted">{trimmer.value}</span>
      </span>
      <span className={draft === undefined ? 'warn' : ''}>{draft === undefined ? 'not set' : `${Math.round(draft * 100)}%`}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={Math.round((draft ?? 0.5) * 100)}
        aria-label={`Wiper position of ${trimmer.ref}`}
        onChange={(e) => setDraft(Number(e.target.value) / 100)}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
    </li>
  )
}

/** The models of the transistors and diodes, each editable as SPICE text. */
function Models({ netlist, simulation, onChange }: { netlist: Netlist; simulation: Simulation; onChange: (simulation: Simulation) => void }) {
  const needed = valuesNeedingModels(netlist)
  const [editing, setEditing] = useState<string | null>(null)
  if (needed.size === 0) return null
  const changeModel = (value: string, text: string) => {
    const { [value]: _old, ...others } = simulation.models
    onChange({ ...simulation, models: text.trim() ? { ...others, [value]: text } : others })
  }
  return (
    <Section
      title={`Models (${needed.size})`}
      help={{ title: 'Models', text: 'The SPICE model each semiconductor value runs with. A value without a model cannot be simulated; paste one from the maker\'s data sheet or site.' }}
    >
      <ul className="model-list">
        {[...needed].map(([value, refs]) => (
          <li key={value}>
            <button className="model-row" aria-expanded={editing === value} onClick={() => setEditing(editing === value ? null : value)}>
              <span className="value">{value || '(no value)'}</span>
              <span className="muted">{refs.join(' ')}</span>
              <span className={simulation.models[value] ? 'ok' : 'warn'}>{simulation.models[value] ? 'model' : 'missing'}</span>
            </button>
            {editing === value && (
              <ModelText
                value={simulation.models[value] ?? ''}
                placeholder={`.model ${value} NPN(IS=1e-14 BF=200 ...)`}
                onCommit={(text) => changeModel(value, text)}
              />
            )}
          </li>
        ))}
      </ul>
    </Section>
  )
}

/** SPICE model text, committed when the field loses focus, so an edit is one undo step. */
function ModelText({ value, placeholder, onCommit }: { value: string; placeholder: string; onCommit: (text: string) => void }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  return (
    <textarea
      className="model-text"
      rows={6}
      spellCheck={false}
      value={draft}
      placeholder={placeholder}
      aria-label="SPICE model"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== value && onCommit(draft)}
    />
  )
}

/** What ngspice did: the analysis, its warnings or error, how long it took, and the netlist it ran. */
function SimulationLog({ run }: { run: Run }) {
  const analysis =
    'trace' in run
      ? `Transient: 0 … ${formatQuantity(run.trace.time[run.trace.time.length - 1], 's')}, ${run.trace.time.length} points`
      : 'bode' in run
        ? [
            run.bode.response && `AC sweep driven at ${run.bode.response.inputNet}`,
            run.bode.loop && `loop gain with the loop broken at ${run.bode.loop.at.ref} pin ${run.bode.loop.at.pin}`,
          ]
            .filter(Boolean)
            .join(', ')
        : run.analysis === 'operating point'
          ? 'DC operating point'
          : run.analysis === 'transient'
            ? 'Transient'
            : 'AC sweep'
  return (
    <details className="card" open>
      <summary className="card-title">Simulation log</summary>
      <ul className="log-list">
        <li className="ok">ngspice (WebAssembly)</li>
        <li className={'error' in run ? 'error' : 'ok'}>{analysis}</li>
        {'warnings' in run && run.warnings.map((warning) => <li key={warning} className="warn">{warning}</li>)}
        {'error' in run ? (
          <li>
            <pre className="error simulation-log">{run.error}</pre>
          </li>
        ) : (
          <li className="ok">Finished in {Math.round(run.milliseconds)} ms</li>
        )}
      </ul>
      <details>
        <summary className="muted">SPICE netlist</summary>
        <pre className="simulation-log">{run.netlist}</pre>
      </details>
    </details>
  )
}

function OperatingPointResult({ point }: { point: OperatingPoint }) {
  return (
    <section className="card">
      <h3 className="card-title">Operating point</h3>
      <dl className="properties counts">
        {[...point.volts].filter(([net]) => !isGroundNet(net)).sort(([a], [b]) => naturalCompare(a, b)).map(([net, volts]) => (
          <Quantity key={net} label={net} text={formatQuantity(volts, 'V')} />
        ))}
        {point.dcSources.map((s) => (
          <Quantity key={`source-${s.net}`} label={`${s.net} source`} text={`${formatQuantity(s.amps, 'A')} · ${formatQuantity(s.amps * s.volts, 'W')}`} />
        ))}
      </dl>
      {point.transistors.length > 0 && (
        <table className="transistor-table">
          <thead>
            <tr><th>Part</th><th>Vbe</th><th>Vce</th><th>Ic</th><th>Ib</th></tr>
          </thead>
          <tbody>
            {point.transistors.map((t) => (
              <tr key={t.ref}>
                <td>{t.ref}</td>
                <td>{formatQuantity(t.vbe, 'V')}</td>
                <td>{formatQuantity(t.vce, 'V')}</td>
                <td>{formatQuantity(t.ic, 'A')}</td>
                <td>{formatQuantity(t.ib, 'A')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

const Quantity = ({ label, text }: { label: string; text: string }) => (
  <>
    <dt>{label}</dt>
    <dd>{text}</dd>
  </>
)
