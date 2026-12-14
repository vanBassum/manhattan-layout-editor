import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { isGroundNet, naturalCompare } from '../../model/netlist'
import type { AmplifierProfile, AmplifierSetup, Netlist, Simulation } from '../../model/types'
import { PROFILE_LABELS, PROFILE_MEASUREMENTS, MEASUREMENT_LABELS, type AmplifierReport, type Curve } from '../../simulation/amplifierTest'
import { partValue } from '../../simulation/spiceNetlist'
import { LineChart, type ChartSeries, type ReferenceSeries, type SeriesSlot } from '../chart/LineChart'
import { HelpHint } from '../HelpHint'
import { TextField } from '../panels'
import { formatQuantity } from '../quantity'
import { meetsTarget, parsedTarget, reportGroups, reportYaml, type ReportGroup, type ReportRow } from './reportRows'

// The amplifier test's page: what it measured as a datasheet, each value beside the target the project
// sets for it, if any, and another run's when one is picked to compare with; then the curves.

interface ScreenProps {
  run: AmplifierReport | undefined
  /** Another run to compare with: the run before this one, or another project tab's. */
  reference: { label: string; report: AmplifierReport } | undefined
  progress: { label: string; done: number; total: number } | undefined
  /** The project's targets, by row key. */
  targets: Record<string, string>
  onTargets: (targets: Record<string, string>) => void
  leading: ReactNode
  trailing: ReactNode
}

export function AmplifierTestScreen({ run, reference, progress, targets, onTargets, leading, trailing }: ScreenProps) {
  const groups = useMemo(() => (run ? reportGroups(run) : []), [run])
  const compared = useMemo(() => (reference ? reportGroups(reference.report) : []), [reference])
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    // The run compared with follows as a second YAML document, so the two can be set side by side.
    await navigator.clipboard.writeText(reportYaml(run!, undefined, targets) + (reference ? `---\n${reportYaml(reference.report, reference.label, targets)}` : ''))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <div className="instrument">
      <div className="instrument-toolbar">
        {leading}
        {run && (
          <>
            <span className="toolbar-separator" />
            <button className="toolbar-button" onClick={copy} title="Copy every measured value, with the set-up, as YAML: and the compared run's after it">
              {copied ? 'Copied' : 'Copy YAML'}
            </button>
          </>
        )}
        <span className="toolbar-spacer" />
        {progress && (
          <span className="amp-progress" role="status">
            <progress max={progress.total} value={progress.done} />
            {progress.label}
          </span>
        )}
        {trailing}
      </div>
      {run ? (
        <div className="amp-report">
          <div className="amp-summary">
            <strong>{PROFILE_LABELS[run.setup.profile]}</strong>
            <span className="muted">
              {run.setup.output} into {run.setup.load} ({formatQuantity(run.loadOhms, 'Ω')}), tested at {formatQuantity(run.setup.watts, 'W')} and{' '}
              {formatQuantity(run.setup.hertz, 'Hz')}
            </span>
          </div>
          <div className="amp-groups">
            {groups.map((group) => (
              <GroupTable
                key={group.title}
                group={group}
                compared={compared.find((g) => g.title === group.title)}
                referenceLabel={reference?.label}
                targets={targets}
                onTarget={(key, text) => {
                  const next = { ...targets }
                  if (text.trim()) next[key] = text.trim()
                  else delete next[key]
                  onTargets(next)
                }}
              />
            ))}
          </div>
          <div className="amp-charts">
            {CHARTS.map((chart) => (
              <ChartCard key={chart.title} chart={chart} report={run} reference={reference} />
            ))}
          </div>
        </div>
      ) : (
        <div className="instrument-empty">
          <p className="muted">{progress ? `Measuring: ${progress.label}` : 'Press Run to measure the circuit as an amplifier.'}</p>
        </div>
      )}
    </div>
  )
}

interface GroupProps {
  group: ReportGroup
  compared: ReportGroup | undefined
  referenceLabel: string | undefined
  targets: Record<string, string>
  onTarget: (key: string, text: string) => void
}

/** A value's cell, green or red when it has a target. */
function ValueCell({ row, target, className }: { row: ReportRow | undefined; target: string | undefined; className?: string }) {
  const met = row && meetsTarget(row, target)
  return <td className={[className, met === true ? 'met' : met === false ? 'missed' : ''].filter(Boolean).join(' ') || undefined}>{row?.value ?? '–'}</td>
}

function GroupTable({ group, compared, referenceLabel, targets, onTarget }: GroupProps) {
  return (
    <section className="card amp-group">
      <h3 className="card-title">{group.title}</h3>
      <table className="amp-table">
        <thead>
          <tr>
            <th>Parameter</th>
            <th>Value</th>
            <th>
              <HelpHint
                help={{
                  title: 'Target',
                  text: 'What the value should be, in the unit it is shown in: "≥ 200k", "≤ 0.01", "< -90" or a range "10 .. 12". Saved with the project; a value without one is not judged.',
                }}
              >
                Target
              </HelpHint>
            </th>
            {referenceLabel && <th title={referenceLabel}>Compared</th>}
          </tr>
        </thead>
        <tbody>
          {group.rows.map((row) => (
            <tr key={row.key}>
              <td>{row.label}</td>
              <ValueCell row={row} target={targets[row.key]} />
              <td className="amp-target">
                <TargetInput text={targets[row.key] ?? ''} onChange={(text) => onTarget(row.key, text)} />
              </td>
              {referenceLabel && <ValueCell row={compared?.rows.find((r) => r.key === row.key)} target={targets[row.key]} className="muted" />}
            </tr>
          ))}
        </tbody>
      </table>
      {group.problems.map((problem) => (
        <p key={problem} className="warn amp-problem">
          {problem}
        </p>
      ))}
    </section>
  )
}

/** A target, kept as typed until Enter or leaving the field; Escape goes back. */
function TargetInput({ text, onChange }: { text: string; onChange: (text: string) => void }) {
  const [draft, setDraft] = useState(text)
  useEffect(() => setDraft(text), [text])
  const invalid = draft.trim() !== '' && !parsedTarget(draft)
  const commit = () => draft !== text && onChange(draft)
  return (
    <input
      className={invalid ? 'invalid' : undefined}
      value={draft}
      placeholder="–"
      spellCheck={false}
      title={invalid ? 'Write "≥ 200k", "≤ 0.01", "< -90" or "10 .. 12"' : undefined}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') setDraft(text)
      }}
    />
  )
}

// ---------- Charts ----------

interface ChartData {
  x: number[]
  series: { name: string; values: number[]; readout?: number[]; format?: (value: number) => string }[]
}

interface Chart {
  title: string
  xUnit: string
  xLabel: string
  yUnit: string
  logX?: boolean
  guides?: number[]
  data: (report: AmplifierReport) => ChartData | undefined
}

const curve = (c: Curve | undefined, name: string, map: (y: number) => number = (y) => y): ChartData | undefined =>
  c && { x: c.x, series: [{ name, values: c.y.map(map) }] }
const db = (value: number) => 20 * Math.log10(value)
const thdDb = (fraction: number) => db(fraction)
const percentText = (fraction: number) => `${Number((fraction * 100).toPrecision(3))} %`

const CHARTS: Chart[] = [
  {
    title: 'Frequency response',
    xUnit: 'Hz',
    xLabel: 'f',
    yUnit: 'dB',
    logX: true,
    data: (r) => r.response && { x: r.response.hertz, series: [{ name: 'Gain', values: r.response.decibels }] },
  },
  {
    title: 'Loop gain',
    xUnit: 'Hz',
    xLabel: 'f',
    yUnit: 'dB',
    logX: true,
    guides: [0],
    data: (r) => r.loop && { x: r.loop.hertz, series: [{ name: 'Loop gain', values: r.loop.decibels }] },
  },
  {
    title: 'Loop phase',
    xUnit: 'Hz',
    xLabel: 'f',
    yUnit: '°',
    logX: true,
    guides: [-180],
    data: (r) => r.loop && { x: r.loop.hertz, series: [{ name: 'Loop phase', values: r.loop.degrees.map((d) => d - Math.round(r.loop!.degrees[0] / 360) * 360) }] },
  },
  {
    title: 'Margins against output current',
    xUnit: 'A',
    xLabel: 'I',
    yUnit: '° · dB',
    data: (r) =>
      r.marginsVsCurrent && {
        x: r.marginsVsCurrent.amps,
        series: [
          { name: 'Phase margin', values: r.marginsVsCurrent.phaseMargin, format: (v) => `${v.toFixed(1)}°` },
          { name: 'Gain margin', values: r.marginsVsCurrent.gainMargin, format: (v) => `${v.toFixed(1)} dB` },
        ],
      },
  },
  {
    title: 'Phase margin against capacitive load',
    xUnit: 'F',
    xLabel: 'C',
    yUnit: '°',
    logX: true,
    guides: [45],
    data: (r) => {
      const c = r.capacitiveLoad
      if (!c) return undefined
      const keep = c.farads.map((f, k) => (f > 0 ? k : -1)).filter((k) => k >= 0)
      return { x: keep.map((k) => c.farads[k]), series: [{ name: 'Phase margin', values: keep.map((k) => c.phaseMargin[k]), format: (v) => `${v.toFixed(1)}°` }] }
    },
  },
  {
    title: 'THD against frequency',
    xUnit: 'Hz',
    xLabel: 'f',
    yUnit: 'dB',
    logX: true,
    data: (r) => {
      const c = r.distortionVsFrequency
      return c && { x: c.x, series: [{ name: 'THD', values: c.y.map(thdDb), readout: c.y, format: percentText }] }
    },
  },
  {
    title: 'THD against output power',
    xUnit: 'W',
    xLabel: 'P',
    yUnit: 'dB',
    logX: true,
    data: (r) => {
      const p = r.power
      if (!p) return undefined
      const order = p.watts.map((_, k) => k).sort((a, b) => p.watts[a] - p.watts[b])
      return { x: order.map((k) => p.watts[k]), series: [{ name: 'THD', values: order.map((k) => thdDb(p.thd[k])), readout: order.map((k) => p.thd[k]), format: percentText }] }
    },
  },
  {
    title: 'Spectrum at the test level',
    xUnit: 'Hz',
    xLabel: 'f',
    yUnit: 'dBc',
    data: (r) => curve(r.distortion?.spectrum, 'Output'),
  },
  {
    title: 'Small step',
    xUnit: 's',
    xLabel: 't',
    yUnit: 'V',
    data: (r) => curve(r.step?.small.wave, 'Output'),
  },
  {
    title: 'Large step',
    xUnit: 's',
    xLabel: 't',
    yUnit: 'V',
    data: (r) => curve(r.step?.large.wave, 'Output'),
  },
  {
    title: 'Output impedance',
    xUnit: 'Hz',
    xLabel: 'f',
    yUnit: 'dBΩ',
    logX: true,
    data: (r) =>
      r.outputImpedance && {
        x: r.outputImpedance.hertz,
        series: [{ name: '|Zout|', values: r.outputImpedance.ohms.map(db), readout: r.outputImpedance.ohms, format: (v) => formatQuantity(v, 'Ω') }],
      },
  },
  {
    title: 'Supply rejection',
    xUnit: 'Hz',
    xLabel: 'f',
    yUnit: 'dB',
    logX: true,
    data: (r) =>
      r.supplyRejection && { x: r.supplyRejection.hertz, series: r.supplyRejection.supplies.slice(0, 3).map((s) => ({ name: `PSRR ${s.net}`, values: s.decibels })) },
  },
  {
    title: 'Noise density',
    xUnit: 'Hz',
    xLabel: 'f',
    yUnit: 'nV/√Hz',
    logX: true,
    data: (r) =>
      r.noise && {
        x: r.noise.hertz,
        series: [
          { name: 'Output', values: r.noise.output.map((v) => v * 1e9), readout: r.noise.output, format: (v) => formatQuantity(v, 'V/√Hz') },
          { name: 'Input', values: r.noise.input.map((v) => v * 1e9), readout: r.noise.input, format: (v) => formatQuantity(v, 'V/√Hz') },
        ],
      },
  },
  {
    title: 'Idle current against temperature',
    xUnit: '°C',
    xLabel: 'T',
    yUnit: 'A',
    data: (r) => r.temperature && { x: r.temperature.celsius, series: [{ name: 'Idle current', values: r.temperature.idle }] },
  },
  {
    title: 'S-parameters',
    xUnit: 'Hz',
    xLabel: 'f',
    yUnit: 'dB',
    logX: true,
    data: (r) =>
      r.sParameters && {
        x: r.sParameters.hertz,
        series: [
          { name: 'S21', values: r.sParameters.s21 },
          { name: 'S11', values: r.sParameters.s11 },
          { name: 'S22', values: r.sParameters.s22 },
        ],
      },
  },
  {
    title: 'Noise figure',
    xUnit: 'Hz',
    xLabel: 'f',
    yUnit: 'dB',
    logX: true,
    data: (r) => r.noiseFigure && { x: r.noiseFigure.hertz, series: [{ name: 'NF', values: r.noiseFigure.decibels }] },
  },
]

function ChartCard({ chart, report, reference }: { chart: Chart; report: AmplifierReport; reference: ScreenProps['reference'] }) {
  const data = chart.data(report)
  if (!data || data.x.length < 2) return null
  const series: ChartSeries[] = data.series.map((s, k) => ({ ...s, slot: (k + 1) as SeriesSlot }))
  const other = reference && chart.data(reference.report)
  const references: ReferenceSeries[] = other
    ? other.series.flatMap((s, k) => (k < series.length ? [{ ...s, name: `${s.name} · ${reference.label}`, x: other.x, slot: (k + 1) as SeriesSlot }] : []))
    : []
  return (
    <section className="card amp-chart">
      <h3 className="card-title">{chart.title}</h3>
      <LineChart
        x={data.x}
        xUnit={chart.xUnit}
        xLabel={chart.xLabel}
        yUnit={chart.yUnit}
        logX={chart.logX}
        series={series}
        references={references}
        guides={chart.guides}
        height={220}
      />
    </section>
  )
}

// ---------- Set-up ----------

interface SetupProps {
  netlist: Netlist
  /** The set-up in use: as stored, else as found. */
  setup: AmplifierSetup | undefined
  simulation: Simulation
  onChange: (simulation: Simulation) => void
}

/** The amplifier test's settings: the profile, where the output and load are, and the test level. */
export function AmplifierSetupFields({ netlist, setup, simulation, onChange }: SetupProps) {
  const nets = useMemo(
    () => [...new Set(netlist.components.flatMap((c) => c.pins.map((p) => p.net)))].filter((n) => n && !isGroundNet(n)).sort(naturalCompare),
    [netlist],
  )
  const loads = netlist.components.filter((c) => /^R/i.test(c.ref) && c.pins.length === 2).map((c) => c.ref).sort(naturalCompare)
  if (!setup) return <p className="warn">Add a load: a resistor from the output to ground, called RL1, for the amplifier test.</p>
  const change = (changes: Partial<AmplifierSetup>) => onChange({ ...simulation, amplifier: { ...setup, ...changes } })
  const number = (text: string, unit: RegExp) => {
    const value = partValue(text.replace(unit, '').trim())
    return value !== undefined && value > 0 ? value : undefined
  }
  const measurements = PROFILE_MEASUREMENTS[setup.profile]
  return (
    <div className="amp-setup">
      <label>
        <HelpHint
          help={{
            title: 'Profile',
            icon: 'wave',
            text: (
              <>
                Which measurements run and which targets they are checked against. This profile measures:{' '}
                {measurements.map((id) => MEASUREMENT_LABELS[id]).join(', ')}.
              </>
            ),
          }}
        >
          Profile
        </HelpHint>
        <select value={setup.profile} onChange={(e) => change({ profile: e.target.value as AmplifierProfile })}>
          {(Object.keys(PROFILE_LABELS) as AmplifierProfile[]).map((p) => (
            <option key={p} value={p}>
              {PROFILE_LABELS[p]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Output
        <select value={setup.output} onChange={(e) => change({ output: e.target.value })}>
          {!nets.includes(setup.output) && <option value={setup.output}>{setup.output}</option>}
          {nets.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        <HelpHint help={{ title: 'Load', text: 'The resistor the output drives, to ground: its resistance turns the output voltage into watts.' }}>Load</HelpHint>
        <select value={setup.load} onChange={(e) => change({ load: e.target.value })}>
          {!loads.includes(setup.load) && <option value={setup.load}>{setup.load}</option>}
          {loads.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      <div className="range-fields">
        <label>
          <HelpHint help={{ title: 'Test level', text: 'The output power, into the load, at which distortion, noise and intermodulation are measured, e.g. 1 W.' }}>Level</HelpHint>
          <TextField value={formatQuantity(setup.watts, 'W')} label="Test level" placeholder="1 W" onCommit={(text) => change({ watts: number(text, /W$/i) ?? setup.watts })} />
        </label>
        <label>
          <HelpHint help={{ title: 'Test frequency', text: 'The frequency at which distortion, impedances, supply rejection and noise are read, e.g. 1 kHz.' }}>Frequency</HelpHint>
          <TextField value={formatQuantity(setup.hertz, 'Hz')} label="Test frequency" placeholder="1 kHz" onCommit={(text) => change({ hertz: number(text, /Hz$/i) ?? setup.hertz })} />
        </label>
      </div>
      {measurements.includes('sParameters') && (
        <label>
          <HelpHint help={{ title: 'Reference impedance', text: 'The source and load impedance of the S-parameters and the noise figure, usually 50 Ω.' }}>Z0</HelpHint>
          <TextField value={formatQuantity(setup.ohms, 'Ω')} label="Reference impedance" placeholder="50 Ω" onCommit={(text) => change({ ohms: number(text, /Ω$|ohms?$/i) ?? setup.ohms })} />
        </label>
      )}
    </div>
  )
}
