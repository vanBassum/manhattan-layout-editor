import { useEffect, useMemo, useState } from 'react'
import { errorText } from '../errorText'
import { isGroundNet, naturalCompare } from '../model/netlist'
import type { BodeRange, ComponentDefinition, NetComponent, Netlist, Simulation, Source } from '../model/types'
import { runSpice } from '../simulation/ngspice'
import {
  bodeNetlist,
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
  type OperatingPoint,
  type SpiceCircuit,
  type Transient,
} from '../simulation/spiceNetlist'
import { Icon } from './icons'
import { NumberField, Section, TextField } from './panels'
import { formatQuantity } from './quantity'
import { LineChart, type Cursors, type SeriesSlot } from './chart/LineChart'
import { measure, measureBode, stabilityMargins } from '../simulation/waveform'

type Analysis = 'operating point' | 'transient' | 'bode plot'

const ANALYSES: { analysis: Analysis; label: string }[] = [
  { analysis: 'operating point', label: 'Operating point (DC)' },
  { analysis: 'transient', label: 'Transient' },
  { analysis: 'bode plot', label: 'Bode plot (AC)' },
]

type Outcome =
  | { point: OperatingPoint; warnings: string[] }
  | { trace: Transient; sourceNet: string; warnings: string[] }
  | { response: FrequencyResponse; warnings: string[] }
  | { error: string }

/** What a run gave, with the netlist it ran, so the panel can tell when the schematic has changed since. */
type Run = { analysis: Analysis; netlist: string; milliseconds: number } & Outcome

/** The netlist `analysis` runs for the circuit as it is now; undefined for a transient or Bode plot without a wave source. */
function netlistFor(analysis: Analysis, circuit: SpiceCircuit, bode: BodeRange): string | undefined {
  if (analysis === 'operating point') return operatingPointNetlist(circuit)
  if (waveSources(circuit.sources).length === 0) return undefined
  return analysis === 'transient' ? transientNetlist(circuit) : bodeNetlist(circuit, bode)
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
 * Runs analyses of the schematic and keeps the last run of each. Runs belong to the project they
 * ran: another `projectId` starts without any.
 */
export function useSimulation(netlist: Netlist, definitions: Record<string, ComponentDefinition> | undefined, simulation: Simulation, projectId: string): SimulationSession {
  const [tab, setTab] = useState<Analysis>('operating point')
  const [stored, setStored] = useState<{ projectId: string; runs: Partial<Record<Analysis, Run>> }>({ projectId, runs: {} })
  const [running, setRunning] = useState(false)
  const runs = stored.projectId === projectId ? stored.runs : {}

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
      const { vectors, warnings } = await runSpice(text)
      outcome =
        analysis === 'operating point'
          ? { point: readOperatingPoint(built, vectors), warnings }
          : analysis === 'transient'
            ? { trace: readTransient(built, vectors), sourceNet: waveSources(built.sources)[0].net, warnings }
            : { response: readFrequencyResponse(built, vectors), warnings }
    } catch (e) {
      outcome = { error: errorText(e) }
    }
    const run: Run = { analysis, netlist: text, milliseconds: performance.now() - started, ...outcome }
    setStored((previous) => ({ projectId, runs: { ...(previous.projectId === projectId ? previous.runs : {}), [analysis]: run } }))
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
}

/** The simulation's sidebar: Run, its sources, its trimmers' positions and the models its semiconductors need. */
export function SimulationSidebar({ session, netlist, definitions, simulation, onChange }: SimulationSidebarProps) {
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
      <Section title="Run">
        <div className="simulation-run">
          {'problems' in circuit && (
            <ul className="check-list">
              {circuit.problems.map((problem) => (
                <li key={problem} className="warn">{problem}</li>
              ))}
            </ul>
          )}
          {tab !== 'operating point' && !('problems' in circuit) && !canRun && (
            <p className="warn">Give a source a square or sine wave to run a {tab}.</p>
          )}
          {tab === 'bode plot' && <BodeRangeFields simulation={simulation} onChange={onChange} />}
          <button className="run-button" disabled={running || !canRun} onClick={session.runTab}>
            {running ? 'Running…' : `Run ${tab}`}
          </button>
        </div>
      </Section>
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
  const { tab, setTab, runs } = session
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
      {run ? (
        <RunResult run={run} outdated={session.currentNetlist(run.analysis) !== run.netlist} />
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

function RunResult({ run, outdated }: { run: Run; outdated: boolean }) {
  return (
    <div className="simulation-result">
      {outdated && <p className="warn">The circuit changed since this run.</p>}
      {'point' in run && <OperatingPointResult point={run.point} />}
      {'trace' in run && <TransientResult trace={run.trace} sourceNet={run.sourceNet} />}
      {'response' in run && <BodeResult response={run.response} />}
      <SimulationLog run={run} />
    </div>
  )
}

/** What ngspice did: the analysis, its warnings or error, how long it took, and the netlist it ran. */
function SimulationLog({ run }: { run: Run }) {
  const analysis =
    'trace' in run
      ? `Transient: 0 … ${formatQuantity(run.trace.time[run.trace.time.length - 1], 's')}, ${run.trace.time.length} points`
      : 'response' in run
        ? `AC sweep: ${formatQuantity(run.response.hertz[0], 'Hz')} … ${formatQuantity(run.response.hertz[run.response.hertz.length - 1], 'Hz')}, ${run.response.hertz.length} points, driven at ${run.response.inputNet}`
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
 * The transient: the nets shown (the wave source's net and an output to start with), the plot with
 * cursors A and B, and measurements of every shown net.
 */
function TransientResult({ trace, sourceNet }: { trace: Transient; sourceNet: string }) {
  const nets = [...trace.volts.keys()].sort(naturalCompare)
  const output = likelyOutput(nets, sourceNet)
  const { shown, toggle } = useShownNets(output ? [sourceNet, output] : [sourceNet])
  const [cursors, setCursors] = useState<Cursors>({})
  const traces = [...shown].map(([net, series]) => ({ net, series, volts: trace.volts.get(net)! }))
  const end = trace.time[trace.time.length - 1]
  const setCursor = (cursor: keyof Cursors, text: string) => {
    const seconds = partValue(text)
    if (seconds !== undefined && seconds <= end) setCursors({ ...cursors, [cursor]: seconds })
  }
  const span = cursors.a !== undefined && cursors.b !== undefined ? Math.abs(cursors.b - cursors.a) : undefined

  return (
    <>
      <section className="card">
        <h3 className="card-title">Transient — {traces.map((t) => `V(${t.net})`).join(', ') || 'no nets shown'}</h3>
        <NetChips nets={nets} shown={shown} onToggle={toggle} />
        {traces.length > 0 && (
          <LineChart
            x={trace.time}
            xUnit="s"
            xLabel="t"
            yUnit="V"
            series={traces.map((t) => ({ name: `V(${t.net})`, values: t.volts, slot: t.series }))}
            cursors={{ values: cursors, onChange: (cursor, seconds) => setCursors({ ...cursors, [cursor]: seconds }) }}
          />
        )}
        <p className="muted hint">Scroll to zoom in time, drag to pan, double-click to show all. Click places cursor A, Shift+click B.</p>
      </section>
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
              <tr><th>Net</th><th>max</th><th>min</th><th>pk-pk</th><th>avg</th></tr>
            </thead>
            <tbody>
              {traces.map((t) => {
                const m = measure(trace.time, t.volts)
                return (
                  <tr key={t.net}>
                    <td><span className={`line-key series-${t.series}`} aria-hidden="true" />{t.net}</td>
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

const decibelText = (value: number) => `${value.toFixed(2)} dB`
const degreeText = (value: number) => `${value.toFixed(1)}°`
/** Steps the gain axis takes: 3 dB is half power, 6 dB half voltage, 20 dB a factor ten. */
const DECIBEL_STEPS = [1, 3, 6, 10, 20, 40]
/** Steps the phase axis takes: fractions of a half turn. */
const DEGREE_STEPS = [15, 30, 45, 90, 180]

/**
 * The Bode plot: gain and phase of the nets shown (an output to start with) against the input source,
 * over frequency on a logarithmic axis, and each shown net's peak gain and -3 dB points.
 */
function BodeResult({ response }: { response: FrequencyResponse }) {
  const { hertz, inputNet } = response
  // The input is 0 dB and 0° throughout: nothing to see.
  const nets = [...response.nets.keys()].filter((net) => net !== inputNet).sort(naturalCompare)
  const output = likelyOutput(nets, inputNet)
  const { shown, toggle } = useShownNets(output ? [output] : [])
  const curves = [...shown].map(([net, slot]) => {
    const { decibels, degrees } = response.nets.get(net)!
    return { net, slot, decibels, degrees, ...measureBode(hertz, decibels), ...stabilityMargins(hertz, decibels, degrees) }
  })
  const cutoff = (value: number | undefined) => (value === undefined ? '–' : formatQuantity(value, 'Hz'))
  // The margins of the first net shown are marked on the plots: where it crosses 0 dB and -180°.
  const first = curves[0]
  const unity = first?.unityHertz
  const crossover = first?.phaseCrossoverHertz

  return (
    <>
      <section className="card">
        <h3 className="card-title">Bode plot — {curves.map((c) => `V(${c.net})`).join(', ') || 'no nets shown'} against V({inputNet})</h3>
        <NetChips nets={nets} shown={shown} onToggle={toggle} />
        {curves.length > 0 && (
          <>
            <LineChart
              x={hertz}
              xUnit="Hz"
              xLabel="f"
              yUnit="dB"
              logX
              formatValue={decibelText}
              yTickSteps={DECIBEL_STEPS}
              guides={[0]}
              markers={[
                ...(unity === undefined ? [] : [{ x: unity }]),
                ...(crossover === undefined ? [] : [{ x: crossover, label: `GM ${first.gainMargin!.toFixed(1)} dB` }]),
              ]}
              series={curves.map((c) => ({ name: `V(${c.net})`, values: c.decibels, slot: c.slot }))}
            />
            <LineChart
              x={hertz}
              xUnit="Hz"
              xLabel="f"
              yUnit="°"
              logX
              formatValue={degreeText}
              yTickSteps={DEGREE_STEPS}
              guides={[-180]}
              markers={[
                ...(unity === undefined ? [] : [{ x: unity, label: `PM ${first.phaseMargin!.toFixed(0)}°` }]),
                ...(crossover === undefined ? [] : [{ x: crossover }]),
              ]}
              height={220}
              series={curves.map((c) => ({ name: `V(${c.net})`, values: c.degrees, slot: c.slot }))}
            />
          </>
        )}
        <p className="muted hint">
          Gain and phase against a 1 V sine on {inputNet}. Scroll to zoom in frequency, drag to pan, double-click to show all. Phase margin
          (PM) and gain margin (GM) read the curve as a loop gain: they tell about stability when it is one.
        </p>
      </section>
      <section className="card">
        <h3 className="card-title">Measurements</h3>
        <table className="measurement-table">
          <thead>
            <tr><th>Net</th><th>peak</th><th>at</th><th>-3 dB low</th><th>-3 dB high</th><th>PM</th><th>GM</th></tr>
          </thead>
          <tbody>
            {curves.map((c) => (
              <tr key={c.net}>
                <td><span className={`line-key series-${c.slot}`} aria-hidden="true" />{c.net}</td>
                <td>{decibelText(c.peakDecibels)}</td>
                <td>{formatQuantity(c.peakHertz, 'Hz')}</td>
                <td>{cutoff(c.lowCutoffHertz)}</td>
                <td>{cutoff(c.highCutoffHertz)}</td>
                <td title={c.unityHertz === undefined ? 'Never falls through 0 dB' : `At ${formatQuantity(c.unityHertz, 'Hz')}`}>
                  {c.phaseMargin === undefined ? '–' : `${c.phaseMargin.toFixed(0)}°`}
                </td>
                <td title={c.phaseCrossoverHertz === undefined ? 'Never falls through -180°' : `At ${formatQuantity(c.phaseCrossoverHertz, 'Hz')}`}>
                  {c.gainMargin === undefined ? '–' : `${c.gainMargin.toFixed(1)} dB`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}

const Quantity = ({ label, text }: { label: string; text: string }) => (
  <>
    <dt>{label}</dt>
    <dd>{text}</dd>
  </>
)
