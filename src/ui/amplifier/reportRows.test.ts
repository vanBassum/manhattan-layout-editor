import { describe, expect, it } from 'vitest'
import type { AmplifierReport } from '../../simulation/amplifierTest'
import { meetsTarget, parsedTarget, reportGroups, reportYaml, shownNumber } from './reportRows'

const base: AmplifierReport = {
  setup: { profile: 'audio', output: 'OUT', load: 'RL1', watts: 1, hertz: 1000, ohms: 50 },
  loadOhms: 8,
  testPeak: 4,
  measured: ['response', 'loop', 'marginsVsCurrent'],
  problems: {},
}

describe('reportGroups', () => {
  const response = { hertz: [1, 1e6], decibels: [20.8, 20.8], degrees: [0, 0], gain: 11.05, phase: 0, high: 150e3, peaking: 0, inputOhms: [1e4, 1e4] }

  it('writes each measured value with its unit', () => {
    const gain = reportGroups({ ...base, response }).find((g) => g.title === 'Gain')!.rows
    expect(gain.find((r) => r.key === 'gain')!.value).toBe('11.05 V/V (20.9 dB)')
    expect(gain.find((r) => r.key === 'high')!.value).toBe('150 kHz')
  })

  it('reads shown values and targets in the shown unit', () => {
    expect(shownNumber('150 kHz')).toBe(150e3)
    expect(shownNumber('59.6 mA')).toBeCloseTo(0.0596)
    expect(shownNumber('−96.0 dBc')).toBe(-96)
    expect(shownNumber('12.3 V/µs')).toBe(12.3)
    expect(parsedTarget('≥ 200k')).toEqual({ min: 200e3 })
    expect(parsedTarget('<= 0.01 %')).toEqual({ max: 0.01 })
    expect(parsedTarget('12 .. 10')).toEqual({ min: 10, max: 12 })
    expect(parsedTarget('fast')).toBeUndefined()
  })

  it('judges a row only against a target set for it', () => {
    const rows = reportGroups({ ...base, response }).find((g) => g.title === 'Gain')!.rows
    const high = rows.find((r) => r.key === 'high')!
    expect(meetsTarget(high, '≥ 200k')).toBe(false)
    expect(meetsTarget(high, '≥ 100 kHz')).toBe(true)
    expect(meetsTarget(high, undefined)).toBeUndefined()
    expect(meetsTarget(high, 'soon')).toBeUndefined()
    expect(reportYaml({ ...base, response }, undefined, { high: '≥ 200k' })).toContain(
      '  Bandwidth (upper −3 dB): {value: "150 kHz", target: "≥ 200k", met: false}',
    )
  })

  it('gives everything as YAML', () => {
    const yaml = reportYaml({ ...base, response, problems: { loop: 'Choose where to break the loop' } })
    expect(yaml).toContain('amplifier test:\n  profile: audio\n  output: OUT\n  load: RL1 (8.00 Ω)\n  level: "1.00 W"')
    expect(yaml).toContain('Gain:\n  Gain at 1.00 kHz: "11.05 V/V (20.9 dB)"')
    expect(yaml).toContain('  not measured:\n    - Choose where to break the loop')
    expect(reportYaml(base, 'Broadband')).toContain('amplifier test:\n  run: Broadband\n  profile: audio')
  })

  it('says a problem shared by measurements once, and leaves out groups with nothing', () => {
    const problem = 'Choose where to break the loop'
    const groups = reportGroups({ ...base, problems: { loop: problem, marginsVsCurrent: problem } })
    expect(groups.find((g) => g.title === 'Stability')!.problems).toEqual([problem])
    expect(groups.find((g) => g.title === 'Noise')).toBeUndefined()
  })
})
