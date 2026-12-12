import { describe, expect, it } from 'vitest'
import { extent, measure, measureBode, resample, stabilityMargins } from './waveform'

describe('extent', () => {
  it('finds the lowest and highest of more values than one call can take as arguments', () => {
    // A square wave's edges give ngspice this many time steps; Math.min(...values) throws on them.
    const values = Array.from({ length: 500_000 }, (_, k) => (k === 123_456 ? 7 : k === 400_000 ? -5 : k % 3))
    expect(extent(values)).toEqual({ min: -5, max: 7 })
    expect(measure(values.map((_, k) => k), values)).toMatchObject({ max: 7, min: -5, peakToPeak: 12 })
  })
})

describe('resample', () => {
  it('reads an unevenly stepped waveform at even times, between its steps', () => {
    expect(resample([0, 1, 4], [0, 2, 8], 5)).toEqual({ time: [0, 1, 2, 3, 4], values: [0, 2, 4, 6, 8] })
  })
})

describe('measure', () => {
  it('weighs each value by the time it lasts, as ngspice steps unevenly', () => {
    // 1 V for 3 s, then a quick step to 3 V held for 1 s.
    const result = measure([0, 3, 3, 4], [1, 1, 3, 3])
    expect(result).toEqual({ max: 3, min: 1, peakToPeak: 2, average: 1.5 })
  })

  it('takes a single sample as its own average', () => {
    expect(measure([0], [2]).average).toBe(2)
  })
})

describe('measureBode', () => {
  it('finds the peak and both -3 dB points of a band-pass', () => {
    const hertz = [10, 100, 1000, 10000, 100000]
    const m = measureBode(hertz, [-20, -2, 0, -2, -20])
    expect(m).toMatchObject({ peakDecibels: 0, peakHertz: 1000 })
    // 1 dB beyond -2 dB, of the 18 dB to the next decade.
    expect(m.lowCutoffHertz).toBeCloseTo(10 ** (2 - 1 / 18), 6)
    expect(m.highCutoffHertz).toBeCloseTo(10 ** (4 + 1 / 18), 6)
  })

  it('leaves out a cutoff the sweep does not reach', () => {
    expect(measureBode([10, 100, 1000], [0, -1, -10])).toEqual({ peakDecibels: 0, peakHertz: 10, highCutoffHertz: expect.any(Number) })
  })
})

describe('stabilityMargins', () => {
  it('reads the phase at the 0 dB crossing and the gain at the -180° crossing', () => {
    const hertz = [1e3, 1e4, 1e5, 1e6]
    const m = stabilityMargins(hertz, [40, 20, 0, -20], [-90, -100, -120, -200])
    expect(m.unityHertz).toBeCloseTo(1e5, 6)
    expect(m.phaseMargin).toBeCloseTo(60, 9)
    // -180° lies three quarters of the way from 1e5 to 1e6, where the gain is 15 dB below 0.
    expect(m.phaseCrossoverHertz).toBeCloseTo(10 ** 5.75, 3)
    expect(m.gainMargin).toBeCloseTo(15, 9)
  })

  it('leaves out a margin the sweep does not cross into', () => {
    expect(stabilityMargins([1, 10], [-1, -2], [0, -10])).toEqual({})
  })
})
