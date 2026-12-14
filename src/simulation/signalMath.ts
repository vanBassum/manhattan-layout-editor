// Reading measurements from simulated signals: tones and harmonics in a waveform, the corners of a
// frequency response, a loop's margins, a step's edges. Pure functions on arrays, so they can be tested
// without ngspice.

/** Linear interpolation of `y` at `at` along a rising `x`; on a log axis when `log`. Undefined outside `x`. */
export function interpolate(x: number[], y: number[], at: number, log = false): number | undefined {
  const pos = (v: number) => (log ? Math.log(v) : v)
  for (let k = 1; k < x.length; k++) {
    if (x[k] < at) continue
    if (x[k - 1] > at) return undefined
    const span = pos(x[k]) - pos(x[k - 1])
    const f = span === 0 ? 0 : (pos(at) - pos(x[k - 1])) / span
    return y[k - 1] + (y[k] - y[k - 1]) * f
  }
  return undefined
}

/**
 * The last `seconds` of an evenly sampled waveform: `values` from the sample at or after the start,
 * and the time between samples.
 */
export function lastWindow(time: number[], values: number[], seconds: number): { values: number[]; step: number } {
  const step = (time[time.length - 1] - time[0]) / (time.length - 1)
  const count = Math.min(values.length, Math.round(seconds / step))
  return { values: values.slice(values.length - count), step }
}

/** The peak amplitude of the tone at `hertz` in evenly sampled `values`, with the mean taken out. */
export function toneAmplitude(values: number[], step: number, hertz: number): number {
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  let re = 0
  let im = 0
  for (let s = 0; s < values.length; s++) {
    const a = 2 * Math.PI * hertz * s * step
    re += (values[s] - mean) * Math.cos(a)
    im += (values[s] - mean) * Math.sin(a)
  }
  return (2 * Math.hypot(re, im)) / values.length
}

/** Peak amplitudes of the fundamental `hertz` and its harmonics up to `count`, first the fundamental. */
export const harmonics = (values: number[], step: number, hertz: number, count: number): number[] =>
  Array.from({ length: count }, (_, k) => toneAmplitude(values, step, hertz * (k + 1)))

/** Total harmonic distortion as a fraction: the harmonics' root sum of squares against the fundamental. */
export const thdOf = (amplitudes: number[]) => Math.sqrt(amplitudes.slice(1).reduce((sum, a) => sum + a * a, 0)) / amplitudes[0]

/**
 * The spectrum of evenly sampled `values` whose window holds whole periods of `fundamental`: every bin
 * from one over the window up to `maxHertz`, in dB against the fundamental.
 */
export function spectrum(values: number[], step: number, fundamental: number, maxHertz: number): { hertz: number[]; dbc: number[] } {
  const binHertz = 1 / (values.length * step)
  const reference = toneAmplitude(values, step, fundamental)
  const hertz: number[] = []
  const dbc: number[] = []
  for (let f = binHertz; f <= maxHertz + binHertz / 2; f += binHertz) {
    hertz.push(f)
    dbc.push(20 * Math.log10(Math.max(toneAmplitude(values, step, f), reference * 1e-9) / reference))
  }
  return { hertz, dbc }
}

/**
 * Where a response `decibels` falls 3 dB below its value at `reference` Hz: going down in frequency
 * (low) and up (high). Each is undefined when it stays within 3 dB to the end of the sweep.
 */
export function corners(hertz: number[], decibels: number[], reference: number): { low?: number; high?: number; peaking: number } {
  const at = interpolate(hertz, decibels, reference, true)
  if (at === undefined) return { peaking: 0 }
  const level = at - 3
  const start = hertz.findIndex((f) => f >= reference)
  const crossing = (k: number, j: number) => Math.exp(Math.log(hertz[k]) + ((level - decibels[k]) / (decibels[j] - decibels[k])) * (Math.log(hertz[j]) - Math.log(hertz[k])))
  let low: number | undefined
  for (let k = start; k > 0; k--) {
    if (decibels[k - 1] < level) {
      low = crossing(k, k - 1)
      break
    }
  }
  let high: number | undefined
  let peak = at
  for (let k = start; k < hertz.length; k++) {
    peak = Math.max(peak, decibels[k])
    if (k > start && decibels[k] < level) {
      high = crossing(k - 1, k)
      break
    }
  }
  return { ...(low === undefined ? {} : { low }), ...(high === undefined ? {} : { high }), peaking: peak - at }
}

/** A loop's stability margins, from its loop gain's magnitude (dB) and phase (°). */
export interface Margins {
  /** Where the loop gain falls through 0 dB, in Hz. */
  crossover?: number
  /** 180° plus the phase there. */
  phaseMargin?: number
  /** How far below 0 dB the loop gain is where its phase reaches -180°. */
  gainMargin?: number
  /** Where the phase reaches -180°, in Hz. */
  gainMarginHertz?: number
}

/**
 * The margins of a negative feedback loop. Its phase is taken relative to its value at the lowest
 * frequency, brought within ±180°, so a loop that starts at 0° counts down to -180°.
 */
export function margins(hertz: number[], decibels: number[], degrees: number[]): Margins {
  const turns = Math.round(degrees[0] / 360)
  const phase = degrees.map((d) => d - turns * 360)
  const result: Margins = {}
  const lerp = (a: number, b: number, f: number) => a + (b - a) * f
  const logLerp = (k: number, f: number) => Math.exp(lerp(Math.log(hertz[k - 1]), Math.log(hertz[k]), f))
  for (let k = 1; k < hertz.length; k++) {
    if (result.crossover === undefined && decibels[k - 1] > 0 && decibels[k] <= 0) {
      const f = decibels[k - 1] / (decibels[k - 1] - decibels[k])
      result.crossover = logLerp(k, f)
      result.phaseMargin = 180 + lerp(phase[k - 1], phase[k], f)
    }
    if (result.gainMargin === undefined && phase[k - 1] > -180 && phase[k] <= -180) {
      const f = (phase[k - 1] + 180) / (phase[k - 1] - phase[k])
      result.gainMarginHertz = logLerp(k, f)
      result.gainMargin = -lerp(decibels[k - 1], decibels[k], f)
    }
  }
  return result
}

/** The group delay at `at` Hz, in seconds: minus the slope of the phase (°) against angular frequency. */
export function groupDelay(hertz: number[], degrees: number[], at: number): number | undefined {
  const k = hertz.findIndex((f) => f >= at)
  if (k <= 0) return undefined
  return -((degrees[k] - degrees[k - 1]) * (Math.PI / 180)) / (2 * Math.PI * (hertz[k] - hertz[k - 1]))
}

/** The root of the integral of `density`² (per √Hz) from `from` to `to` Hz: the rms in that band. */
export function bandRms(hertz: number[], density: number[], from: number, to: number): number {
  let sum = 0
  for (let k = 1; k < hertz.length; k++) {
    const a = Math.max(hertz[k - 1], from)
    const b = Math.min(hertz[k], to)
    if (b <= a) continue
    const da = interpolate(hertz, density, a, true)!
    const db = interpolate(hertz, density, b, true)!
    sum += ((da * da + db * db) / 2) * (b - a)
  }
  return Math.sqrt(sum)
}

/** How a step settles: its levels and edges, read between the step at `edge` and `end`. */
export interface StepMetrics {
  /** Level before the edge and where it settles, in volts. */
  from: number
  to: number
  /** 10 to 90% of the step, in seconds. */
  edgeSeconds: number
  /** How far it goes past where it settles, in % of the step. */
  overshootPercent: number
  /** From the edge until it stays within 1% of the step from where it settles, in seconds. */
  settlingSeconds: number
  /** The steepest the edge gets, over a few samples, in V/s. */
  slew: number
}

/**
 * A step's measures from an evenly sampled waveform: the level before `edge` is the mean of the
 * `before` seconds up to it, where it settles the mean of the last fifth before `end`.
 */
export function stepMetrics(time: number[], values: number[], edge: number, end: number, before: number): StepMetrics {
  const mean = (a: number, b: number) => {
    let sum = 0
    let n = 0
    for (let k = 0; k < time.length; k++) {
      if (time[k] >= a && time[k] <= b) {
        sum += values[k]
        n++
      }
    }
    return sum / n
  }
  const from = mean(edge - before, edge)
  const to = mean(end - (end - edge) / 5, end)
  const size = to - from
  const crossing = (fraction: number) => {
    const level = from + size * fraction
    for (let k = 1; k < time.length; k++) {
      if (time[k] <= edge) continue
      if ((values[k] - level) * Math.sign(size) >= 0) {
        const f = (level - values[k - 1]) / (values[k] - values[k - 1])
        return time[k - 1] + (time[k] - time[k - 1]) * f
      }
    }
    return NaN
  }
  let beyond = 0
  let lastOutside = edge
  for (let k = 0; k < time.length; k++) {
    if (time[k] <= edge || time[k] > end) continue
    beyond = Math.max(beyond, (values[k] - to) * Math.sign(size))
    if (Math.abs(values[k] - to) > Math.abs(size) * 0.01) lastOutside = time[k]
  }
  // The steepest slope, each over four samples so that one sample's rounding does not count.
  let slew = 0
  for (let k = 4; k < time.length; k++) {
    if (time[k - 4] < edge || time[k] > end) continue
    slew = Math.max(slew, Math.abs(values[k] - values[k - 4]) / (time[k] - time[k - 4]))
  }
  return {
    from,
    to,
    edgeSeconds: crossing(0.9) - crossing(0.1),
    overshootPercent: (100 * beyond) / Math.abs(size),
    settlingSeconds: lastOutside - edge,
    slew,
  }
}
