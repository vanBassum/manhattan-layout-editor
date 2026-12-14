import { describe, expect, it } from 'vitest'
import { bandRms, corners, groupDelay, harmonics, interpolate, lastWindow, margins, spectrum, stepMetrics, thdOf, toneAmplitude } from './signalMath'

const range = (n: number, f: (k: number) => number) => Array.from({ length: n }, (_, k) => f(k))
/** Log-spaced frequencies, 20 per decade from 1 Hz to 100 MHz. */
const sweep = range(161, (k) => 10 ** (k / 20))

describe('interpolate', () => {
  it('reads between points, on a log axis too, and nothing outside them', () => {
    expect(interpolate([0, 10], [0, 100], 2.5)).toBe(25)
    expect(interpolate([1, 100], [0, 2], 10, true)).toBeCloseTo(1, 12)
    expect(interpolate([1, 2], [0, 1], 3)).toBeUndefined()
  })
})

describe('tones and harmonics', () => {
  const step = 1e-6
  const time = range(4000, (k) => k * step)
  // 1 kHz at 2 V with 1% of third harmonic and a DC level.
  const values = time.map((t) => 3 + 2 * Math.sin(2 * Math.PI * 1e3 * t) + 0.02 * Math.sin(2 * Math.PI * 3e3 * t))

  it('finds each tone and leaves the DC level out', () => {
    expect(toneAmplitude(values, step, 1e3)).toBeCloseTo(2, 9)
    expect(toneAmplitude(values, step, 3e3)).toBeCloseTo(0.02, 9)
    expect(toneAmplitude(values, step, 2e3)).toBeLessThan(1e-9)
  })

  it('gives the distortion of the harmonics against the fundamental', () => {
    const amplitudes = harmonics(values, step, 1e3, 10)
    expect(amplitudes).toHaveLength(10)
    expect(thdOf(amplitudes)).toBeCloseTo(0.01, 6)
  })

  it('takes the last whole periods of a waveform', () => {
    const window = lastWindow(time, values, 2e-3)
    expect(window.values).toHaveLength(2000)
    expect(window.step).toBeCloseTo(step, 12)
  })

  it('draws the spectrum in dB against the fundamental', () => {
    const { hertz, dbc } = spectrum(values, step, 1e3, 5e3)
    expect(hertz[0]).toBeCloseTo(250, 6)
    expect(dbc[hertz.findIndex((f) => Math.abs(f - 1e3) < 1)]).toBeCloseTo(0, 6)
    expect(dbc[hertz.findIndex((f) => Math.abs(f - 3e3) < 1)]).toBeCloseTo(-40, 3)
  })
})

describe('frequency responses', () => {
  // A band-pass of 10 Hz to 100 kHz, single poles, 20 dB of gain.
  const response = sweep.map((f) => 10 / Math.hypot(1, 10 / f) / Math.hypot(1, f / 1e5))
  const decibels = response.map((g) => 20 * Math.log10(g))

  it('finds both -3 dB corners from the gain at a reference frequency', () => {
    const found = corners(sweep, decibels, 1e3)
    expect(found.low).toBeCloseTo(10, 0)
    expect(found.high! / 1e5).toBeCloseTo(1, 1)
    expect(found.peaking).toBeLessThan(0.01)
  })

  it('reads the margins of a loop with three poles', () => {
    // 60 dB with poles at 100 Hz, 1 MHz and 2 MHz.
    const loop = sweep.map((f) => {
      const parts = [100, 1e6, 2e6].map((p) => ({ size: Math.hypot(1, f / p), angle: -Math.atan(f / p) }))
      return { db: 60 - parts.reduce((s, p) => s + 20 * Math.log10(p.size), 0), deg: (parts.reduce((s, p) => s + p.angle, 0) * 180) / Math.PI }
    })
    const m = margins(sweep, loop.map((l) => l.db), loop.map((l) => l.deg))
    expect(m.crossover).toBeGreaterThan(5e4)
    expect(m.crossover).toBeLessThan(1e5)
    expect(m.phaseMargin).toBeGreaterThan(80)
    expect(m.gainMargin).toBeGreaterThan(20)
    expect(m.gainMarginHertz! / 1.41e6).toBeCloseTo(1, 1)
  })

  it('measures group delay as the slope of the phase', () => {
    // A pure delay of 1 µs: its phase falls 360° per MHz.
    const degrees = sweep.map((f) => -360 * f * 1e-6)
    expect(groupDelay(sweep, degrees, 1e3)).toBeCloseTo(1e-6, 12)
  })

  it('adds up noise over a band', () => {
    // 10 nV/√Hz across 20 Hz to 20 kHz is about 1.41 µV rms.
    expect(bandRms(sweep, sweep.map(() => 10e-9), 20, 20e3)).toBeCloseTo(10e-9 * Math.sqrt(19980), 10)
  })
})

describe('steps', () => {
  // From -1 to 1 V at 10 µs, first order with a time constant of 1 µs.
  const time = range(4000, (k) => k * 1e-8)
  const values = time.map((t) => (t < 10e-6 ? -1 : 1 - 2 * Math.exp(-(t - 10e-6) / 1e-6)))

  it('measures the edge, settling and steepest slope', () => {
    const m = stepMetrics(time, values, 10e-6, 40e-6, 5e-6)
    expect(m.from).toBeCloseTo(-1, 6)
    expect(m.to).toBeCloseTo(1, 6)
    // 10 to 90% of a first-order step takes ln 9 time constants; within 1% after ln 100.
    expect(m.edgeSeconds).toBeCloseTo(Math.log(9) * 1e-6, 8)
    expect(m.settlingSeconds).toBeCloseTo(Math.log(100) * 1e-6, 7)
    expect(m.overshootPercent).toBeLessThan(0.01)
    // The steepest slope is at the edge: 2 V over the time constant.
    expect(m.slew / 2e6).toBeCloseTo(1, 1)
  })
})
