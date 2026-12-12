import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { errorText } from '../errorText'
import { isGroundNet, naturalCompare } from '../model/netlist'
import type { BodeRange, ComponentDefinition, NetComponent, Netlist, Simulation, Source } from '../model/types'
import { runSpice } from '../simulation/ngspice'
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
  type FrequencyResponse,
  type LoopGain,
  type OperatingPoint,
  type SpiceCircuit,
  type Transient,
} from '../simulation/spiceNetlist'
import { Icon } from './icons'
import { NumberField, Section, TextField } from './panels'
import { formatQuantity, formatTick } from './quantity'
import { LineChart, type Cursors, type SeriesSlot } from './chart/LineChart'
import { measure, measureBode, stabilityMargins } from '../simulation/waveform'
import {
  autoScale,
  couplingShift,
  DIVISIONS,
  MAX_CHANNELS,
  newChannel,
  nextNet,
  parseVolts,
  sharedScale,
  startChannels,
  toDivisions,
  VOLTS_PER_DIV,
  withCoupling,
  type Channel,
  type Coupling,
} from './scope'
import { referencesFor, runsOf, withOpenTabsOnly, withRun, type Reference, type RunStore } from './simulationRuns'

type Analysis = 'operating point' | 'transient' | 'bode plot'

const ANALYSES: { analysis: Analysis; label: string }[] = [
  { analysis: 'operating point', label: 'Operating point (DC)' },
  { analysis: 'transient', label: 'Transient' },
  { analysis: 'bode plot', label: 'Bode plot (AC)' },
]

/**
 * Where the transient's scope channels go: a place in the simulation's sidebar, while it shows the
 * transient. Without one they stay under the plot.
 */
export const ChannelSlot = createContext<HTMLElement | null>(null)

type Outcome =
  | { point: OperatingPoint; warnings: string[] }
  | { trace: Transient; sourceNet: string; warnings: string[] }
  | { bode: BodeOutcome; warnings: string[] }
  | { error: string }

/** What a run gave, with the netlist it ran, so the panel can tell when the schematic has changed since. */
type Run = { analysis: Analysis; netlist: string; milliseconds: number } & Outcome

/** A failed run has nothing to compare with. */
const comparable = (run: Run) => !('error' in run)

/** A Bode plot's two sweeps: from the input source to every net, and around the loop where it is broken. */
interface BodeOutcome {
  response?: FrequencyResponse
  loop?: LoopGain
}

/** The netlists a Bode plot runs: the response to its wave source, if it has one, and the loop gain, if the loop is broken. */
function bodeNetlists(circuit: SpiceCircuit, bode: BodeRange): { response?: string; loop?: string } {
  return {
    ...(waveSources(circuit.sources).length ? { response: bodeNetlist(circuit, bode) } : {}),
    ...(circuit.loop ? { loop: loopGainNetlist(circuit, bode) } : {}),
  }
}

/**
 * The netlist `analysis` runs for the circuit as it is now, both of a Bode plot's in one text;
 * undefined for a transient without a wave source, or a Bode plot with neither a wave source nor a broken loop.
 */
function netlistFor(analysis: Analysis, circuit: SpiceCircuit, bode: BodeRange): string | undefined {
  if (analysis === 'operating point') return operatingPointNetlist(circuit)
  if (analysis === 'transient') return waveSources(circuit.sources).length ? transientNetlist(circuit) : undefined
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
  /** The netlist `analysis` would run now; a run of another netlist is out of date. */
  currentNetlist: (analysis: Analysis) => string | undefined
  /** The operating point of the circuit as it is now; missing until one ran for it. */
  operatingPoint: OperatingPoint | undefined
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
  const runAnalysis = async (analysis: Analysis, built: SpiceCircuit) => {
    const text = netlistFor(analysis, built, bode)
    if (text === undefined) return
    setRunning(true)
    const started = performance.now()
    let outcome: Outcome
    try {
      if (analysis === 'bode plot') {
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
            : { trace: readTransient(built, vectors), sourceNet: waveSources(built.sources)[0].net, warnings }
      }
    } catch (e) {
      outcome = { error: errorText(e) }
    }
    const run: Run = { analysis, netlist: text, milliseconds: performance.now() - started, ...outcome }
    setStore((previous) => withRun(previous, projectId, analysis, run, comparable))
    setRunning(false)
  }

  const currentNetlist = (analysis: Analysis) => ('problems' in circuit ? undefined : netlistFor(analysis, circuit.circuit, bode))
  const canRun = currentNetlist(tab) !== undefined
  const lastPoint = runs['operating point']
  const operatingPoint =
    lastPoint && 'point' in lastPoint && !('problems' in circuit) && operatingPointNetlist(circuit.circuit) === lastPoint.netlist
      ? lastPoint.point
      : undefined
  return {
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
    operatingPoint,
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
  /** Receives the place for the transient's scope channels, shown below Run while the transient is. */
  channelSlot?: (element: HTMLDivElement | null) => void
}

/**
 * The simulation's sidebar, for the analysis shown: its Run with its settings, the transient's scope
 * channels, and the sources, trimmers' positions and models the semiconductors need.
 */
export function SimulationSidebar({ session, netlist, definitions, simulation, onChange, channelSlot }: SimulationSidebarProps) {
  const nets = useMemo(
    () => [...new Set(netlist.components.flatMap((c) => c.pins.map((p) => p.net)))].filter((n) => n && !isGroundNet(n)).sort(naturalCompare),
    [netlist],
  )
  const { sources } = simulation
  const changeSources = (next: Source[]) => onChange({ ...simulation, sources: next })
  const undrivenNet = nets.find((n) => !sources.some((s) => s.net === n))
  const { tab, circuit, running, canRun } = session

  return (
    <>
      <Section title={ANALYSES.find((a) => a.analysis === tab)?.label ?? 'Run'}>
        <div className="simulation-run">
          {'problems' in circuit && (
            <ul className="check-list">
              {circuit.problems.map((problem) => (
                <li key={problem} className="warn">{problem}</li>
              ))}
            </ul>
          )}
          {tab === 'transient' && !('problems' in circuit) && !canRun && <p className="warn">Give a source a square or sine wave to run a transient.</p>}
          {tab === 'bode plot' && !('problems' in circuit) && !canRun && (
            <p className="warn">Give a source a square or sine wave, or break the loop, to run a Bode plot.</p>
          )}
          {tab === 'bode plot' && (
            <>
              <BodeRangeFields simulation={simulation} onChange={onChange} />
              <LoopBreakField netlist={netlist} simulation={simulation} onChange={onChange} />
            </>
          )}
          <button className="run-button" disabled={running || !canRun} onClick={session.runTab}>
            {running ? 'Running…' : `Run ${tab}`}
          </button>
        </div>
      </Section>
      {tab === 'transient' && <div ref={channelSlot} className="sidebar-slot" />}
      <Section
        title={`Sources (${sources.length})`}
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
    </>
  )
}

/** The simulation's pane: a tab per analysis with its last run. */
export function SimulationResults({ session }: { session: SimulationSession }) {
  const { tab, setTab, runs, references, reference } = session
  const run = runs[tab]
  return (
    <div className="simulation-results">
      <div className="analysis-tabs" role="tablist" aria-label="Analysis">
        {ANALYSES.map(({ analysis, label }) => (
          <button key={analysis} role="tab" aria-selected={tab === analysis} className={tab === analysis ? 'active' : ''} onClick={() => setTab(analysis)}>
            {label}
          </button>
        ))}
      </div>
      {run && tab !== 'operating point' && references.length > 0 && (
        <label className="compare-select">
          Compare with
          <select value={reference?.key ?? ''} onChange={(e) => session.compareWith(e.target.value || undefined)}>
            <option value="">nothing</option>
            {references.map((r) => (
              <option key={r.key} value={r.key}>{r.label}</option>
            ))}
          </select>
          {reference && <span>dashed</span>}
        </label>
      )}
      {run ? (
        <RunResult run={run} reference={reference} outdated={session.currentNetlist(run.analysis) !== run.netlist} />
      ) : (
        <p className="muted">Press Run to see the {tab} here.</p>
      )}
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
    <label className="loop-break" title="A pin the whole feedback loop passes through, e.g. the base of the input transistor the feedback drives">
      <span className="field-label">Loop gain: break the loop at</span>
      <select value={value} aria-label="Break the loop at" onChange={(e) => change(e.target.value)}>
        <option value="">No loop gain</option>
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
    <Section title={`Trimmers (${trimmers.length})`}>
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
    <Section title={`Models (${needed.size})`}>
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

/** A run laid over another to compare: its data, and the name the legend gives it. */
interface Compared<T> {
  label: string
  data: T
}

function RunResult({ run, reference, outdated }: { run: Run; reference: Reference<Run> | undefined; outdated: boolean }) {
  const compared = <T,>(data: T | undefined): Compared<T> | undefined => (reference && data !== undefined ? { label: reference.label, data } : undefined)
  return (
    <div className="simulation-result">
      {outdated && <p className="warn">The circuit changed since this run.</p>}
      {'point' in run && <OperatingPointResult point={run.point} />}
      {'trace' in run && (
        <TransientResult trace={run.trace} sourceNet={run.sourceNet} reference={compared(reference && 'trace' in reference.run ? reference.run.trace : undefined)} />
      )}
      {'bode' in run && <BodeResult bode={run.bode} reference={compared(reference && 'bode' in reference.run ? reference.run.bode : undefined)} />}
      <SimulationLog run={run} />
    </div>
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

/** Up to three nets share one axis: three colours stay distinguishable wherever their lines cross. */
const MAX_TRACES = 3

/** The net an output most likely is: one called out, else the first that is not `besides`. */
const likelyOutput = (nets: string[], besides: string) => nets.find((net) => net !== besides && /out/i.test(net)) ?? nets.find((net) => net !== besides)

/** The nets shown on a chart, each with the colour slot it got when it was switched on and keeps while shown. */
function useShownNets(initial: string[]) {
  const [shown, setShown] = useState<Map<string, SeriesSlot>>(() => new Map(initial.slice(0, MAX_TRACES).map((net, k) => [net, (k + 1) as SeriesSlot])))
  const toggle = (net: string) => {
    const next = new Map(shown)
    if (next.has(net)) next.delete(net)
    else {
      const free = ([1, 2, 3] as const).find((slot) => ![...next.values()].includes(slot))
      if (free === undefined) return
      next.set(net, free)
    }
    setShown(next)
  }
  return { shown, toggle }
}

/** A chip per net that switches it on or off the chart, showing its colour while on. */
function NetChips({ nets, shown, onToggle }: { nets: string[]; shown: Map<string, SeriesSlot>; onToggle: (net: string) => void }) {
  const full = shown.size >= MAX_TRACES
  return (
    <div className="trace-chips" role="group" aria-label="Nets shown">
      {nets.map((net) => {
        const slot = shown.get(net)
        return (
          <button
            key={net}
            className={slot ? 'trace-chip on' : 'trace-chip'}
            aria-pressed={slot !== undefined}
            disabled={!slot && full}
            title={!slot && full ? `At most ${MAX_TRACES} nets at once` : undefined}
            onClick={() => onToggle(net)}
          >
            {slot && <span className={`line-key series-${slot}`} aria-hidden="true" />}
            {net}
          </button>
        )
      })}
    </div>
  )
}

/**
 * The transient as on an oscilloscope: the plot with cursors A and B, a card per channel (the wave
 * source's net and an output to start with) that sets its net, volts per division, offset and
 * coupling, and measurements of every channel shown.
 */
function TransientResult({ trace, sourceNet, reference }: { trace: Transient; sourceNet: string; reference?: Compared<Transient> }) {
  const nets = [...trace.volts.keys()].sort(naturalCompare)
  const output = likelyOutput(nets, sourceNet)
  const [channels, setChannels] = useState<Channel[]>(() => startChannels(nets, output ? [sourceNet, output] : [sourceNet], trace.time, trace.volts))
  const [cursors, setCursors] = useState<Cursors>({})
  const change = (slot: SeriesSlot, changes: Partial<Channel>) => setChannels(channels.map((c) => (c.slot === slot ? { ...c, ...changes } : c)))
  const add = () => {
    const net = nextNet(nets, channels)
    const channel = net === undefined ? undefined : newChannel(channels, net, trace.time, trace.volts.get(net))
    if (channel) setChannels([...channels, channel].sort((a, b) => a.slot - b.slot))
  }

  // Each channel drawn: shown, and on a net this run has. Its wave in divisions; the tooltip reads volts.
  const drawn = channels.flatMap((channel) => {
    const volts = channel.visible ? trace.volts.get(channel.net) : undefined
    return volts ? [{ channel, volts, name: `CH${channel.slot} V(${channel.net})` }] : []
  })
  const series = drawn.map(({ channel, volts, name }) => ({
    name,
    values: toDivisions(channel, volts, couplingShift(channel.coupling, trace.time, volts)),
    readout: volts,
    slot: channel.slot,
  }))
  // The drawn channels the compared run has too, on the same scale.
  const compared = reference
    ? drawn.flatMap(({ channel, name }) => {
        const volts = reference.data.volts.get(channel.net)
        if (!volts) return []
        const values = toDivisions(channel, volts, couplingShift(channel.coupling, reference.data.time, volts))
        return [{ name: `${name} · ${reference.label}`, x: reference.data.time, values, readout: volts, slot: channel.slot }]
      })
    : []
  // Grid lines read in volts when every channel drawn shares its scale, else in divisions.
  const shared = sharedScale(drawn.map((d) => d.channel))
  const half = DIVISIONS / 2
  // Where each channel has 0 V (with AC coupling: where its wave averages).
  const levels = drawn.map(({ channel }) => ({ y: -channel.offset / channel.voltsPerDiv, slot: channel.slot }))

  const end = trace.time[trace.time.length - 1]
  const setCursor = (cursor: keyof Cursors, text: string) => {
    const seconds = partValue(text)
    if (seconds !== undefined && seconds <= end) setCursors({ ...cursors, [cursor]: seconds })
  }
  const span = cursors.a !== undefined && cursors.b !== undefined ? Math.abs(cursors.b - cursors.a) : undefined
  // The channels go to the sidebar where it has a place for them.
  const slot = useContext(ChannelSlot)
  const addButton = (
    <button
      className={slot ? 'section-action' : 'header-button'}
      onClick={add}
      disabled={channels.length >= MAX_CHANNELS}
      title={channels.length >= MAX_CHANNELS ? `At most ${MAX_CHANNELS} channels: more colours would no longer stay apart` : 'Add a channel'}
    >
      <Icon name="plus" />
      {slot ? 'Add' : 'Add channel'}
    </button>
  )
  const channelCards = (
    <div className="channel-cards">
      {channels.map((channel) => (
        <ChannelCard
          key={channel.slot}
          channel={channel}
          nets={nets}
          missing={!trace.volts.has(channel.net)}
          onChange={(changes) =>
            changes.coupling ? change(channel.slot, withCoupling(channel, changes.coupling, trace.time, trace.volts.get(channel.net))) : change(channel.slot, changes)
          }
          onAutoScale={() => {
            const volts = trace.volts.get(channel.net)
            if (volts) change(channel.slot, autoScale(trace.time, volts, channel.coupling))
          }}
          onRemove={() => setChannels(channels.filter((c) => c.slot !== channel.slot))}
        />
      ))}
      {channels.length === 0 && <p className="muted">No channels: add one to see a net.</p>}
    </div>
  )

  return (
    <>
      <section className="card">
        <h3 className="card-title">Transient — {drawn.map((d) => `V(${d.channel.net})`).join(', ') || 'no channels shown'}</h3>
        <LineChart
          x={trace.time}
          xUnit="s"
          xLabel="t"
          yUnit={shared ? 'V' : 'div'}
          formatValue={(volts) => formatQuantity(volts, 'V')}
          yFixed={{
            min: -half,
            max: half,
            step: 1,
            label: (div) => (shared ? formatTick(shared.offset + div * shared.voltsPerDiv) : String(div)),
          }}
          levels={levels}
          series={series}
          references={compared}
          cursors={{ values: cursors, onChange: (cursor, seconds) => setCursors({ ...cursors, [cursor]: seconds }) }}
        />
        <p className="muted hint">
          Scroll to zoom in time, drag to pan, double-click to show all. Click places cursor A, Shift+click B. The arrows on the left are each channel's 0 V.
        </p>
      </section>
      {slot ? createPortal(<Section title="Channels" action={addButton}>{channelCards}</Section>, slot) : (
        <section className="card">
          <div className="channels-head">
            <h3 className="card-title">Channels</h3>
            {addButton}
          </div>
          {channelCards}
        </section>
      )}
      <div className="card-row">
        <section className="card">
          <h3 className="card-title">Cursors</h3>
          <div className="cursor-fields">
            {(['a', 'b'] as const).map((cursor) => (
              <label key={cursor}>
                <span className="cursor-badge">{cursor.toUpperCase()}</span>
                <TextField
                  value={cursors[cursor] === undefined ? '' : formatQuantity(cursors[cursor]!, 's')}
                  label={`Cursor ${cursor.toUpperCase()}`}
                  placeholder="click the plot"
                  onCommit={(text) => setCursor(cursor, text)}
                />
              </label>
            ))}
            <span>Δt = {span === undefined ? '–' : formatQuantity(span, 's')}</span>
            <span>f = {span ? formatQuantity(1 / span, 'Hz') : '–'}</span>
          </div>
        </section>
        <section className="card">
          <h3 className="card-title">Measurements</h3>
          <table className="measurement-table">
            <thead>
              <tr><th>Channel</th><th>max</th><th>min</th><th>pk-pk</th><th>avg</th></tr>
            </thead>
            <tbody>
              {[
                ...drawn.map((d) => ({ key: d.name, name: d.name, slot: d.channel.slot, time: trace.time, volts: d.volts, reference: false })),
                ...compared.map((c) => ({ key: c.name, name: c.name, slot: c.slot, time: c.x, volts: c.readout, reference: true })),
              ].map((t) => {
                const m = measure(t.time, t.volts)
                return (
                  <tr key={t.key}>
                    <td><span className={`line-key ${t.reference ? 'reference ' : ''}series-${t.slot}`} aria-hidden="true" />{t.name}</td>
                    <td>{formatQuantity(m.max, 'V')}</td>
                    <td>{formatQuantity(m.min, 'V')}</td>
                    <td>{formatQuantity(m.peakToPeak, 'V')}</td>
                    <td>{formatQuantity(m.average, 'V')}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
      </div>
    </>
  )
}

/** One scope channel: which net, how many volts per division, where 0 V sits, DC or AC; shown or hidden, fitted, removed. */
function ChannelCard({
  channel,
  nets,
  missing,
  onChange,
  onAutoScale,
  onRemove,
}: {
  channel: Channel
  nets: string[]
  /** Its net is not in this run, e.g. after the schematic changed. */
  missing: boolean
  onChange: (changes: Partial<Channel>) => void
  onAutoScale: () => void
  onRemove: () => void
}) {
  const name = `CH${channel.slot}`
  const steps = VOLTS_PER_DIV.includes(channel.voltsPerDiv) ? VOLTS_PER_DIV : [...VOLTS_PER_DIV, channel.voltsPerDiv].sort((a, b) => a - b)
  return (
    <div className={`channel-card series-${channel.slot}`}>
      <div className="channel-card-head">
        <span className={`channel-badge series-${channel.slot}`}>{name}</span>
        <button
          className="icon-button"
          aria-pressed={channel.visible}
          aria-label={channel.visible ? `Hide ${name}` : `Show ${name}`}
          title={channel.visible ? 'Hide this channel' : 'Show this channel'}
          onClick={() => onChange({ visible: !channel.visible })}
        >
          <Icon name={channel.visible ? 'eye' : 'eyeOff'} />
        </button>
        <span className="channel-card-spacer" />
        <button className="channel-auto" onClick={onAutoScale} disabled={missing} title="Fit this channel's wave to the screen">
          Auto scale
        </button>
        <button className="icon-button" aria-label={`Remove ${name}`} title="Remove this channel" onClick={onRemove}>
          <Icon name="trash" />
        </button>
      </div>
      <div className="channel-card-fields">
        <label>
          <span>Net</span>
          <select value={channel.net} onChange={(e) => onChange({ net: e.target.value })} aria-label={`${name} net`}>
            {missing && <option value={channel.net}>{channel.net} (not in this run)</option>}
            {nets.map((net) => (
              <option key={net} value={net}>{net}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Scale</span>
          <select value={channel.voltsPerDiv} onChange={(e) => onChange({ voltsPerDiv: Number(e.target.value) })} aria-label={`${name} volts per division`}>
            {steps.map((step) => (
              <option key={step} value={step}>{formatQuantity(step, 'V')}/div</option>
            ))}
          </select>
        </label>
        <label>
          <span>Offset</span>
          <TextField
            value={formatQuantity(channel.offset, 'V')}
            label={`${name} offset`}
            placeholder="0 V"
            onCommit={(text) => {
              const volts = parseVolts(text)
              if (volts !== undefined) onChange({ offset: volts })
            }}
          />
        </label>
        <label>
          <span>Coupling</span>
          <select value={channel.coupling} onChange={(e) => onChange({ coupling: e.target.value as Coupling })} aria-label={`${name} coupling`}>
            <option value="dc">DC</option>
            <option value="ac">AC</option>
          </select>
        </label>
      </div>
    </div>
  )
}

const decibelText = (value: number) => `${value.toFixed(2)} dB`
const degreeText = (value: number) => `${value.toFixed(1)}°`
/** Steps the gain axis takes: 3 dB is half power, 6 dB half voltage, 20 dB a factor ten. */
const DECIBEL_STEPS = [1, 3, 6, 10, 20, 40]
/** Steps the phase axis takes: fractions of a half turn. */
const DEGREE_STEPS = [15, 30, 45, 90, 180]

const hertzText = (value: number | undefined) => (value === undefined ? '–' : formatQuantity(value, 'Hz'))

/**
 * The Bode plot, of either sweep: the response of the nets to the input source, or the loop gain
 * with its phase and gain margins.
 */
function BodeResult({ bode, reference }: { bode: BodeOutcome; reference?: Compared<BodeOutcome> }) {
  const [view, setView] = useState<'response' | 'loop'>(bode.loop ? 'loop' : 'response')
  const shown = view === 'loop' && bode.loop ? 'loop' : bode.response ? 'response' : 'loop'
  const output = bode.response && likelyOutput([...bode.response.nets.keys()].sort(naturalCompare), bode.response.inputNet)
  return (
    <section className="card">
      <div className="bode-head">
        <div className="analysis-tabs" role="tablist" aria-label="Bode plot of">
          <button
            role="tab"
            aria-selected={shown === 'response'}
            className={shown === 'response' ? 'active' : ''}
            disabled={!bode.response}
            title={bode.response ? 'How the nets respond to the input source' : 'Give a source a square or sine wave to see this'}
            onClick={() => setView('response')}
          >
            {bode.response ? `${output ?? 'Nets'} / ${bode.response.inputNet}` : 'Response'}
          </button>
          <button
            role="tab"
            aria-selected={shown === 'loop'}
            className={shown === 'loop' ? 'active' : ''}
            disabled={!bode.loop}
            title={bode.loop ? 'The loop gain, with its phase and gain margins' : 'Choose where to break the loop, under Run, to see this'}
            onClick={() => setView('loop')}
          >
            Loop gain
          </button>
        </div>
      </div>
      {shown === 'response' && bode.response && (
        <ResponsePlot response={bode.response} reference={reference?.data.response && { label: reference.label, data: reference.data.response }} />
      )}
      {shown === 'loop' && bode.loop && <LoopGainPlot loop={bode.loop} reference={reference?.data.loop && { label: reference.label, data: reference.data.loop }} />}
    </section>
  )
}

/** Gain and phase of the nets shown (an output to start with) against the input source, with their peak and -3 dB points. */
function ResponsePlot({ response, reference }: { response: FrequencyResponse; reference?: Compared<FrequencyResponse> }) {
  const { hertz, inputNet } = response
  // The input is 0 dB and 0° throughout: nothing to see.
  const nets = [...response.nets.keys()].filter((net) => net !== inputNet).sort(naturalCompare)
  const output = likelyOutput(nets, inputNet)
  const { shown, toggle } = useShownNets(output ? [output] : [])
  const [cutoffs, setCutoffs] = useState(false)
  const curves = [...shown].map(([net, slot]) => {
    const { decibels, degrees } = response.nets.get(net)!
    return { net, slot, decibels, degrees, ...measureBode(hertz, decibels) }
  })
  // The shown nets the compared run has too.
  const compared = reference
    ? curves.flatMap((c) => {
        const net = reference.data.nets.get(c.net)
        return net ? [{ net: c.net, slot: c.slot, ...net, name: `V(${c.net}) · ${reference.label}`, ...measureBode(reference.data.hertz, net.decibels) }] : []
      })
    : []
  // The -3 dB points of the first net shown, when asked for.
  const first = curves[0]
  const marked = cutoffs && first ? [first.lowCutoffHertz, first.highCutoffHertz].filter((f): f is number => f !== undefined) : []

  return (
    <>
      <div className="bode-head">
        <NetChips nets={nets} shown={shown} onToggle={toggle} />
        <label>
          <input type="checkbox" checked={cutoffs} onChange={(e) => setCutoffs(e.target.checked)} />
          −3 dB
        </label>
      </div>
      {curves.length > 0 && (
        <>
          <h4 className="chart-title">Gain (dB)</h4>
          <LineChart
            x={hertz}
            xUnit="Hz"
            xLabel="f"
            yUnit="dB"
            logX
            formatValue={decibelText}
            yTickSteps={DECIBEL_STEPS}
            guides={cutoffs && first ? [first.peakDecibels - 3] : []}
            markers={marked.map((f) => ({ x: f, label: formatQuantity(f, 'Hz') }))}
            series={curves.map((c) => ({ name: `V(${c.net})`, values: c.decibels, slot: c.slot }))}
            references={compared.map((c) => ({ name: c.name, x: reference!.data.hertz, values: c.decibels, slot: c.slot }))}
          />
          <h4 className="chart-title">Phase (°)</h4>
          <LineChart
            x={hertz}
            xUnit="Hz"
            xLabel="f"
            yUnit="°"
            logX
            formatValue={degreeText}
            yTickSteps={DEGREE_STEPS}
            markers={marked.map((f) => ({ x: f }))}
            height={220}
            series={curves.map((c) => ({ name: `V(${c.net})`, values: c.degrees, slot: c.slot }))}
            references={compared.map((c) => ({ name: c.name, x: reference!.data.hertz, values: c.degrees, slot: c.slot }))}
          />
        </>
      )}
      <p className="muted hint">Gain and phase against a 1 V sine on {inputNet}. Scroll to zoom in frequency, drag to pan, double-click to show all.</p>
      <table className="measurement-table">
        <thead>
          <tr><th>Net</th><th>peak</th><th>at</th><th>-3 dB low</th><th>-3 dB high</th></tr>
        </thead>
        <tbody>
          {[...curves.map((c) => ({ ...c, key: c.net, name: c.net, reference: false })), ...compared.map((c) => ({ ...c, key: c.name, reference: true }))].map((c) => (
            <tr key={c.key}>
              <td><span className={`line-key ${c.reference ? 'reference ' : ''}series-${c.slot}`} aria-hidden="true" />{c.name}</td>
              <td>{decibelText(c.peakDecibels)}</td>
              <td>{formatQuantity(c.peakHertz, 'Hz')}</td>
              <td>{hertzText(c.lowCutoffHertz)}</td>
              <td>{hertzText(c.highCutoffHertz)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

/**
 * The loop gain, with its margins drawn where they are read: the phase margin above -180° where the
 * gain crosses 0 dB, the gain margin below 0 dB where the phase crosses -180°.
 */
function LoopGainPlot({ loop, reference }: { loop: LoopGain; reference?: Compared<LoopGain> }) {
  const { hertz, decibels, degrees, at } = loop
  const m = stabilityMargins(hertz, decibels, degrees)
  const r = reference && stabilityMargins(reference.data.hertz, reference.data.decibels, reference.data.degrees)
  const compared = (values: number[]) => (reference ? [{ name: `Loop gain · ${reference.label}`, x: reference.data.hertz, values, slot: 1 as const }] : [])
  const { unityHertz: unity, phaseCrossoverHertz: crossover, phaseMargin, gainMargin } = m
  const markers = [
    ...(unity === undefined ? [] : [{ x: unity, tone: 'pm' as const }]),
    ...(crossover === undefined ? [] : [{ x: crossover, tone: 'gm' as const }]),
  ]
  const series = (values: number[]) => [{ name: 'Loop gain', values, slot: 1 as const }]
  return (
    <>
      <h4 className="chart-title">Gain (dB)</h4>
      <LineChart
        x={hertz}
        xUnit="Hz"
        xLabel="f"
        yUnit="dB"
        logX
        formatValue={decibelText}
        yTickSteps={DECIBEL_STEPS}
        guides={[0]}
        markers={markers}
        arrows={crossover === undefined ? [] : [{ x: crossover, from: -gainMargin!, to: 0, label: `GM ${gainMargin!.toFixed(0)} dB`, tone: 'gm' }]}
        series={series(decibels)}
        references={compared(reference?.data.decibels ?? [])}
      />
      <h4 className="chart-title">Phase (°)</h4>
      <LineChart
        x={hertz}
        xUnit="Hz"
        xLabel="f"
        yUnit="°"
        logX
        formatValue={degreeText}
        yTickSteps={DEGREE_STEPS}
        guides={[-180]}
        markers={markers}
        arrows={unity === undefined ? [] : [{ x: unity, from: -180, to: phaseMargin! - 180, label: `PM ${phaseMargin!.toFixed(0)}°`, tone: 'pm' }]}
        height={260}
        series={series(degrees)}
        references={compared(reference?.data.degrees ?? [])}
      />
      <div className="margin-summary">
        <div className="tone-pm" title={unity === undefined ? 'The loop gain never falls through 0 dB in this sweep' : `At ${formatQuantity(unity, 'Hz')}`}>
          Phase margin <strong>{phaseMargin === undefined ? '–' : `${phaseMargin.toFixed(0)}°`}</strong>
          {r && <span className="muted">{reference!.label}: {r.phaseMargin === undefined ? '–' : `${r.phaseMargin.toFixed(0)}°`}</span>}
        </div>
        <div className="tone-gm" title={crossover === undefined ? 'The phase never falls through -180° in this sweep' : `At ${formatQuantity(crossover, 'Hz')}`}>
          Gain margin <strong>{gainMargin === undefined ? '–' : `${gainMargin.toFixed(1)} dB`}</strong>
          {r && <span className="muted">{reference!.label}: {r.gainMargin === undefined ? '–' : `${r.gainMargin.toFixed(1)} dB`}</span>}
        </div>
      </div>
      <p className="muted hint">
        The loop is broken at {at.ref} pin {at.pin}. Scroll to zoom in frequency, drag to pan, double-click to show all.
      </p>
    </>
  )
}

const Quantity = ({ label, text }: { label: string; text: string }) => (
  <>
    <dt>{label}</dt>
    <dd>{text}</dd>
  </>
)
