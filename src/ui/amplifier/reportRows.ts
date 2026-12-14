import type { AmplifierReport, MeasurementId } from '../../simulation/amplifierTest'
import { interpolate } from '../../simulation/signalMath'
import { formatQuantity } from '../quantity'

// The amplifier test's report as rows of a table, grouped as a datasheet groups them; a row is judged
// only against a target the project sets for it.

export interface ReportRow {
  /** Stays the same between reports, so a row can be compared with another report's. */
  key: string
  label: string
  value: string
  /** The value as the table shows it, in its shown unit ("150 kHz": 150e3), which a target is in. */
  number: number | undefined
}

export interface ReportGroup {
  title: string
  /** Measurements that gave nothing, with why. */
  problems: string[]
  rows: ReportRow[]
}

const q = formatQuantity
const db = (value: number) => 20 * Math.log10(value)
const decibels = (value: number) => `${value.toFixed(1)} dB`
const degrees = (value: number) => `${value.toFixed(1)}°`
/** A fraction as a percentage with three digits, and in dB. */
const percent = (fraction: number) => `${Number((fraction * 100).toPrecision(3))} % (${db(fraction).toFixed(1)} dB)`
const known = (value: number | undefined): value is number => value !== undefined && Number.isFinite(value)

type RowInput = [key: string, label: string, value: number | undefined, text: (value: number) => string]

function rowsOf(inputs: (RowInput | undefined | false)[]): ReportRow[] {
  return inputs.flatMap((input) => {
    if (!input) return []
    const [key, label, value, text] = input
    if (!known(value)) return []
    const shown = text(value)
    return [{ key, label, value: shown, number: Number.isFinite(value) ? shownNumber(shown) : value }]
  })
}

/** The report's rows, in datasheet groups; a group with no rows and no problems is left out. */
export function reportGroups(report: AmplifierReport): ReportGroup[] {
  const { setup } = report
  const at = `at ${q(setup.hertz, 'Hz')}`
  const level = `${q(setup.watts, 'W')}, ${q(setup.hertz, 'Hz')}`
  // Measurements that fail for one reason say it once.
  const problemsOf = (...ids: MeasurementId[]) => [...new Set(ids.flatMap((id) => (report.problems[id] ? [report.problems[id]!] : [])))]
  const { dc, temperature, response, loop, outputImpedance, supplyRejection, noise, distortion, power, step } = report
  const margins = report.marginsVsCurrent
  const worst = margins && margins.phaseMargin.reduce((best, pm, k) => (Number.isFinite(pm) && (best < 0 || pm < margins.phaseMargin[best]) ? k : best), -1)
  const s = report.sParameters?.atTest

  const groups: ReportGroup[] = [
    {
      title: 'DC',
      problems: problemsOf('dc', 'temperature'),
      rows: rowsOf([
        [
          'offset',
          'Output offset',
          dc?.offset,
          (v) => q(v, 'V')
        ],
        ['idle', `Idle current${dc?.idle ? ` (${dc.idle.through.join(', ')})` : ''}`, dc?.idle?.amps, (v) => q(v, 'A')],
        ...(dc?.point.dcSources ?? []).map((source): RowInput => [`supply ${source.net}`, `Supply current ${source.net}`, source.amps, (v) => q(Math.abs(v), 'A')]),
        ['quiescent', 'Quiescent power', dc?.watts, (v) => q(v, 'W')],
        ['offsetDrift', 'Offset drift', temperature?.offsetDrift, (v) => q(v, 'V/°C')],
        ['idleDrift', 'Idle current drift', temperature?.idleDrift, (v) => q(v, 'A/°C')],
      ]),
    },
    {
      title: 'Gain',
      problems: problemsOf('response', 'loop'),
      rows: rowsOf([
        [
          'gain',
          `Gain ${at}`,
          response?.gain,
          (v) => `${v.toPrecision(4)} V/V (${db(v).toFixed(1)} dB)`
        ],
        ['openLoop', `Open-loop gain ${at}`, loop?.openLoopAtTest, decibels],
        ['loopGain', `Loop gain ${at}`, loop?.atTest, decibels],
        ['low', 'Lower −3 dB corner', response?.low, (v) => q(v, 'Hz')],
        [
          'high',
          'Bandwidth (upper −3 dB)',
          response?.high,
          (v) => q(v, 'Hz')
        ],
        ['peaking', 'Peaking', response?.peaking, decibels],
        ['phase', `Phase ${at}`, response?.phase, degrees],
        ['groupDelay', `Group delay ${at}`, response?.groupDelay, (v) => q(v, 's')],
      ]),
    },
    {
      title: 'Stability',
      problems: problemsOf('loop', 'marginsVsCurrent', 'capacitiveLoad', 'sParameters'),
      rows: rowsOf([
        [
          'phaseMargin',
          'Phase margin',
          loop?.margins.phaseMargin,
          degrees
        ],
        [
          'gainMargin',
          'Gain margin',
          loop?.margins.gainMargin ?? (loop ? Infinity : undefined),
          (v) => (Number.isFinite(v) ? decibels(v) : 'phase stays above −180°')
        ],
        ['crossover', 'Unity loop gain', loop?.margins.crossover, (v) => q(v, 'Hz')],
        margins &&
          worst !== undefined &&
          worst >= 0 && [
            'worstPhaseMargin',
            'Least phase margin over output current',
            margins.phaseMargin[worst],
            (v) => `${degrees(v)} at ${q(margins.amps[worst], 'A')}`
          ],
        [
          'capacitive',
          'Largest capacitive load (phase margin ≥ 45°)',
          report.capacitiveLoad ? (report.capacitiveLoad.largest ?? NaN) : undefined,
          (v) => (Number.isFinite(v) ? q(v, 'F') : `above ${q(10e-6, 'F')}`),
        ],
        ['rolletK', `Rollet K ${at}`, s?.k, (v) => v.toPrecision(3)],
        ['mu', `µ ${at}`, s?.mu, (v) => `${v.toPrecision(3)}${v > 1 ? ' (stable)' : ''}`],
      ]),
    },
    {
      title: 'Dynamic',
      problems: problemsOf('step', 'clipping'),
      rows: rowsOf([
        [
          'slewUp',
          'Slew rate rising',
          step?.large.slew,
          (v) => q(v / 1e6, 'V/µs')
        ],
        [
          'slewDown',
          'Slew rate falling',
          step?.largeFall.slew,
          (v) => q(v / 1e6, 'V/µs')
        ],
        ['rise', 'Rise time (10–90 %)', step?.small.edgeSeconds, (v) => q(v, 's')],
        ['fall', 'Fall time (90–10 %)', step?.smallFall.edgeSeconds, (v) => q(v, 's')],
        [
          'overshoot',
          'Overshoot',
          step?.small.overshootPercent,
          (v) => `${v.toFixed(2)} %`
        ],
        [
          'undershoot',
          'Undershoot',
          step?.smallFall.overshootPercent,
          (v) => `${v.toFixed(2)} %`
        ],
        ['settling', 'Settling time (1 %)', step && Math.max(step.small.settlingSeconds, step.smallFall.settlingSeconds), (v) => q(v, 's')],
        ['fullPower', 'Full-power bandwidth', step?.fullPowerBandwidth, (v) => q(v, 'Hz')],
        ['clipping', 'Clipping recovery', report.clipping?.seconds, (v) => q(v, 's')],
      ]),
    },
    {
      title: 'Distortion',
      problems: problemsOf('distortion', 'intermodulation', 'twoTone', 'distortionVsFrequency'),
      rows: rowsOf([
        [
          'thd',
          `THD at ${level}`,
          distortion?.thd,
          percent
        ],
        ['thdN', `THD+N at ${level}`, distortion?.thdPlusNoise, percent],
        ...(distortion?.harmonics.slice(1) ?? []).map((a, k): RowInput => [`h${k + 2}`, `H${k + 2}`, db(a / distortion!.harmonics[0]), (v) => `${v.toFixed(1)} dBc`]),
        ['imd', 'IMD (CCIF 19 + 20 kHz)', report.intermodulation?.fraction, percent],
        ['ip3', 'Output IP3 (two tones)', report.twoTone?.outputIp3Watts, (v) => `${q(v, 'W')} (${(10 * Math.log10(v * 1000)).toFixed(1)} dBm)`],
        ['im3', 'IM3 of the two tones', report.twoTone?.im3Dbc, (v) => `${v.toFixed(1)} dBc`],
      ]),
    },
    {
      title: 'Noise',
      problems: problemsOf('noise', 'noiseFigure'),
      rows: rowsOf([
        ['noiseOut', 'Output noise (20 Hz – 20 kHz)', noise?.outputRms, (v) => q(v, 'V rms')],
        ['noiseIn', `Input noise ${at}`, noise?.inputAtTest, (v) => q(v, 'V/√Hz')],
        ['snr', `SNR at ${q(setup.watts, 'W')}`, distortion?.snr, decibels],
        ['dynamicRange', 'Dynamic range (1 % THD)', power?.dynamicRange, decibels],
        ['nf', `Noise figure (${q(setup.ohms, 'Ω')}) ${at}`, report.noiseFigure?.atTest, decibels],
      ]),
    },
    {
      title: 'Impedance',
      problems: problemsOf('response', 'outputImpedance', 'sParameters'),
      rows: rowsOf([
        ['zin', `Input impedance ${at}`, response && (interpolate(response.hertz, response.inputOhms, setup.hertz, true) ?? NaN), (v) => q(v, 'Ω')],
        ['zout', `Output impedance ${at}`, outputImpedance?.atTest, (v) => q(v, 'Ω')],
        ['damping', `Damping factor (${q(report.loadOhms, 'Ω')})`, outputImpedance?.dampingFactor, (v) => `${v.toPrecision(3)}×`],
        ['s11', 'S11 (input reflection)', s?.s11, decibels],
        ['s21', 'S21 (forward gain)', s?.s21, decibels],
        ['s12', 'S12 (reverse isolation)', s?.s12, decibels],
        ['s22', 'S22 (output reflection)', s?.s22, decibels],
        ['vswrIn', 'VSWR in', s?.vswrIn, (v) => `${v.toPrecision(3)} : 1`],
        ['vswrOut', 'VSWR out', s?.vswrOut, (v) => `${v.toPrecision(3)} : 1`],
      ]),
    },
    {
      title: 'Supply',
      problems: problemsOf('supplyRejection'),
      rows: rowsOf([
        ...(supplyRejection?.supplies ?? []).map((supply): RowInput => [`psrr ${supply.net}`, `PSRR ${supply.net} ${at}`, supply.atTest, decibels]),
        ['efficiency', 'Efficiency at 1 % THD', power?.clip?.efficiency, (v) => `${(v * 100).toFixed(1)} %`],
        ['pae', 'Power-added efficiency at 1 % THD', power?.clip?.addedEfficiency, (v) => `${(v * 100).toFixed(1)} %`],
      ]),
    },
    {
      title: 'Power',
      problems: problemsOf('power'),
      rows: rowsOf([
        ['maxVolts', 'Largest output (1 % THD)', power?.clip?.peak, (v) => q(2 * v, 'Vpp')],
        ['maxAmps', 'Largest output current', power?.clip?.amps, (v) => q(v, 'A peak')],
        ['maxWatts', `Output power at 1 % THD (${q(report.loadOhms, 'Ω')})`, power?.clip?.watts, (v) => q(v, 'W')],
        ['p1db', 'Output at 1 dB compression', power?.compression, (v) => `${q(v, 'W')} (${(10 * Math.log10(v * 1000)).toFixed(1)} dBm)`],
        ...[...(power?.dissipation ?? [])]
          .sort((a, b) => b.watts - a.watts)
          .slice(0, 6)
          .map((d): RowInput => [`dissipation ${d.ref}`, `Dissipation ${d.ref} (most over the sweep)`, d.watts, (v) => q(v, 'W')]),
      ]),
    },
  ]
  return groups.filter((g) => g.rows.length > 0 || g.problems.length > 0)
}

const PREFIXES: Record<string, number> = { p: 1e-12, n: 1e-9, u: 1e-6, µ: 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6, G: 1e9 }

/** The number at the start of a shown value or a target, with its SI prefix: "59.6 mA" is 0.0596. */
export function shownNumber(text: string): number | undefined {
  const match = /^\s*([+\-−]?(?:\d+\.?\d*|\.\d+)(?:e[+\-]?\d+)?)\s*([pnuµmkMG])?/i.exec(text.replace(/−/g, '-'))
  if (!match) return undefined
  const prefix = match[2] && PREFIXES[match[2]]
  return Number(match[1]) * (prefix || 1)
}

export interface Target {
  min?: number
  max?: number
}

/**
 * A target as typed: "≥ 200k", ">= 200 kHz", "≤ 0.01", "< -90", or a range "10 .. 12"; in the unit the
 * value is shown in. Missing when the text says none of these.
 */
export function parsedTarget(text: string): Target | undefined {
  const t = text.trim()
  const bound = /^(≥|>=|>|≤|<=|<)\s*(.+)$/.exec(t)
  if (bound) {
    const n = shownNumber(bound[2])
    if (n === undefined) return undefined
    return /^[≥>]/.test(bound[1]) ? { min: n } : { max: n }
  }
  const range = /^(.+?)\s*(?:\.\.|\bto\b)\s*(.+)$/.exec(t)
  if (!range) return undefined
  const [a, b] = [shownNumber(range[1]), shownNumber(range[2])]
  return a === undefined || b === undefined ? undefined : { min: Math.min(a, b), max: Math.max(a, b) }
}

/** Whether a row meets its target: missing when there is no target, it cannot be read, or the row has no number. */
export function meetsTarget(row: ReportRow, text: string | undefined): boolean | undefined {
  const target = text?.trim() ? parsedTarget(text) : undefined
  if (!target || row.number === undefined || Number.isNaN(row.number)) return undefined
  return (target.min === undefined || row.number >= target.min) && (target.max === undefined || row.number <= target.max)
}

/** A YAML scalar: plain when that reads back as the same text, else double quoted (as JSON quotes it). */
const yamlText = (text: string) => (/^[\w(][^:#\n]*$/.test(text) && !/^(true|false|null|yes|no|on|off|[\d.+-].*)$/i.test(text) ? text : JSON.stringify(text))

/** Every measured value with the set-up, as YAML: a section per group, and why a measurement gave nothing. */
export function reportYaml(report: AmplifierReport, run?: string, targets: Record<string, string> = {}): string {
  const { setup } = report
  const lines = [
    'amplifier test:',
    ...(run ? [`  run: ${yamlText(run)}`] : []),
    `  profile: ${setup.profile}`,
    `  output: ${yamlText(setup.output)}`,
    `  load: ${yamlText(`${setup.load} (${formatQuantity(report.loadOhms, 'Ω')})`)}`,
    `  level: ${yamlText(formatQuantity(setup.watts, 'W'))}`,
    `  frequency: ${yamlText(formatQuantity(setup.hertz, 'Hz'))}`,
    ...(report.measured.includes('sParameters') ? [`  reference impedance: ${yamlText(formatQuantity(setup.ohms, 'Ω'))}`] : []),
  ]
  for (const group of reportGroups(report)) {
    lines.push(`${yamlText(group.title)}:`)
    for (const row of group.rows) {
      const target = targets[row.key]?.trim()
      const met = meetsTarget(row, target)
      const value = target
        ? `{value: ${JSON.stringify(row.value)}, target: ${JSON.stringify(target)}${met === undefined ? '' : `, met: ${met}`}}`
        : yamlText(row.value)
      lines.push(`  ${yamlText(row.label)}: ${value}`)
    }
    if (group.problems.length) lines.push('  not measured:', ...group.problems.map((p) => `    - ${yamlText(p)}`))
  }
  return lines.join('\n') + '\n'
}
