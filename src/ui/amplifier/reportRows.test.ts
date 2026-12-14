import { describe, expect, it } from 'vitest'
import type { AmplifierReport } from '../../simulation/amplifierTest'
import { reportGroups } from './reportRows'

const base: AmplifierReport = {
  setup: { profile: 'audio', output: 'OUT', load: 'RL1', watts: 1, hertz: 1000, ohms: 50 },
  loadOhms: 8,
  testPeak: 4,
  measured: ['response', 'loop', 'marginsVsCurrent'],
  problems: {},
}

describe('reportGroups', () => {
  it('checks values against the profile targets', () => {
    const groups = reportGroups({
      ...base,
      response: { hertz: [1, 1e6], decibels: [20.8, 20.8], degrees: [0, 0], gain: 11.05, phase: 0, high: 150e3, peaking: 0, inputOhms: [1e4, 1e4] },
    })
    const gain = groups.find((g) => g.title === 'Gain')!.rows
    expect(gain.find((r) => r.key === 'gain')!.target).toEqual({ text: '11×', pass: true })
    expect(gain.find((r) => r.key === 'high')!.target).toEqual({ text: '≥ 200 kHz', pass: false })
  })

  it('says a problem shared by measurements once, and leaves out groups with nothing', () => {
    const problem = 'Choose where to break the loop'
    const groups = reportGroups({ ...base, problems: { loop: problem, marginsVsCurrent: problem } })
    expect(groups.find((g) => g.title === 'Stability')!.problems).toEqual([problem])
    expect(groups.find((g) => g.title === 'Noise')).toBeUndefined()
  })
})
