import type { AmplifierProfile } from '../../model/types'
import type { AmplifierReport, MeasurementId } from '../../simulation/amplifierTest'
import { interpolate } from '../../simulation/signalMath'
import { formatQuantity } from '../quantity'

// The amplifier test's report as rows of a table, grouped as a datasheet groups them, each checked
// against its profile's targets where it has one.

/** What a profile asks of an amplifier; a missing target is not checked. */
export interface Targets {
  /** The gain, within 2%. */
  gain?: number
  /** The upper -3 dB corner at least, in Hz. */
  bandwidth?: number
  /** At least, in °. */
  phaseMargin?: number
  /** At least, in dB. */
  gainMargin?: number
  /** THD at the test level and frequency below this fraction. */
  thd?: number
  /** Both slew rates at least, in V/s. */
  slew?: number
  /** The output offset within, in V. */
  offset?: number
  /** Overshoot and undershoot of a small step below, in %. */
  overshoot?: number
}

/** The targets of each profile: proposed values for an amplifier with a gain of 11. */
export const PROFILE_TARGETS: Record<AmplifierProfile, Targets> = {
  audio: { gain: 11, bandwidth: 200e3, phaseMargin: 60, gainMargin: 10, thd: 1e-5, slew: 10e6, offset: 1e-3, overshoot: 5 },
  broadband: { gain: 11, bandwidth: 10e6, phaseMargin: 60, gainMargin: 10, thd: 1e-3, slew: 350e6, offset: 5e-3, overshoot: 10 },
  hf: {},
}

export interface ReportRow {
  /** Stays the same between reports, so a row can be compared with another report's. */
  key: string
  label: string
  value: string
  /** The profile's target and whether the value meets it. */
  target?: { text: string; pass: boolean }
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

type RowInput = [key: string, label: string, value: number | undefined, text: (value: number) => string, target?: { text: string; pass: (value: number) => boolean }]

function rowsOf(inputs: (RowInput | undefined | false)[]): ReportRow[] {
  return inputs.flatMap((input) => {
    if (!input) return []
    const [key, label, value, text, target] = input
    if (!known(value)) return []
    return [{ key, label, value: text(value), ...(target ? { target: { text: target.text, pass: target.pass(value) } } : {}) }]
  })
}

/** The report's rows, in datasheet groups; a group with no rows and no problems is left out. */
export function reportGroups(report: AmplifierReport): ReportGroup[] {
  const t = PROFILE_TARGETS[report.setup.profile]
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
          (v) => q(v, 'V'),
          t.offset === undefined ? undefined : { text: `< ${q(t.offset, 'V')}`, pass: (v) => Math.abs(v) < t.offset! },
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
          (v) => `${v.toPrecision(4)} V/V (${db(v).toFixed(1)} dB)`,
          t.gain === undefined ? undefined : { text: `${t.gain}×`, pass: (v) => Math.abs(v / t.gain! - 1) < 0.02 },
        ],
        ['openLoop', `Open-loop gain ${at}`, loop?.openLoopAtTest, decibels],
        ['loopGain', `Loop gain ${at}`, loop?.atTest, decibels],
        ['low', 'Lower −3 dB corner', response?.low, (v) => q(v, 'Hz')],
        [
          'high',
          'Bandwidth (upper −3 dB)',
          response?.high,
          (v) => q(v, 'Hz'),
          t.bandwidth === undefined ? undefined : { text: `≥ ${q(t.bandwidth, 'Hz')}`, pass: (v) => v >= t.bandwidth! },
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
          degrees,
          t.phaseMargin === undefined ? undefined : { text: `≥ ${t.phaseMargin}°`, pass: (v) => v >= t.phaseMargin! },
        ],
        [
          'gainMargin',
          'Gain margin',
          loop?.margins.gainMargin ?? (loop ? Infinity : undefined),
          (v) => (Number.isFinite(v) ? decibels(v) : 'phase stays above −180°'),
          t.gainMargin === undefined ? undefined : { text: `≥ ${t.gainMargin} dB`, pass: (v) => v >= t.gainMargin! },
        ],
        ['crossover', 'Unity loop gain', loop?.margins.crossover, (v) => q(v, 'Hz')],
        margins &&
          worst !== undefined &&
          worst >= 0 && [
            'worstPhaseMargin',
            'Least phase margin over output current',
            margins.phaseMargin[worst],
            (v) => `${degrees(v)} at ${q(margins.amps[worst], 'A')}`,
            t.phaseMargin === undefined ? undefined : { text: `≥ ${t.phaseMargin}°`, pass: (v) => v >= t.phaseMargin! },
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
          (v) => q(v / 1e6, 'V/µs'),
          t.slew === undefined ? undefined : { text: `≥ ${q(t.slew / 1e6, 'V/µs')}`, pass: (v) => v >= t.slew! },
        ],
        [
          'slewDown',
          'Slew rate falling',
          step?.largeFall.slew,
          (v) => q(v / 1e6, 'V/µs'),
          t.slew === undefined ? undefined : { text: `≥ ${q(t.slew / 1e6, 'V/µs')}`, pass: (v) => v >= t.slew! },
        ],
        ['rise', 'Rise time (10–90 %)', step?.small.edgeSeconds, (v) => q(v, 's')],
        ['fall', 'Fall time (90–10 %)', step?.smallFall.edgeSeconds, (v) => q(v, 's')],
        [
          'overshoot',
          'Overshoot',
          step?.small.overshootPercent,
          (v) => `${v.toFixed(2)} %`,
          t.overshoot === undefined ? undefined : { text: `< ${t.overshoot} %`, pass: (v) => v < t.overshoot! },
        ],
        [
          'undershoot',
          'Undershoot',
          step?.smallFall.overshootPercent,
          (v) => `${v.toFixed(2)} %`,
          t.overshoot === undefined ? undefined : { text: `< ${t.overshoot} %`, pass: (v) => v < t.overshoot! },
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
          percent,
          t.thd === undefined ? undefined : { text: `< ${Number((t.thd * 100).toPrecision(3))} %`, pass: (v) => v < t.thd! },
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
