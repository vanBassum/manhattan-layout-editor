export interface Measurements {
  max: number
  min: number
  peakToPeak: number
  /** The mean over time; ngspice's time steps are uneven, so each value counts for the time it lasts. */
  average: number
}

/**
 * The waveform at `count` evenly spaced times from its first to its last, linearly interpolated:
 * ngspice's own time steps are uneven and far too many to hand around.
 */
export function resample(time: number[], values: number[], count: number): { time: number[]; values: number[] } {
  const start = time[0]
  const end = time[time.length - 1]
  const times = Array.from({ length: count }, (_, k) => (count === 1 ? start : start + ((end - start) * k) / (count - 1)))
  let i = 0
  const sampled = times.map((t) => {
    while (i < time.length - 2 && time[i + 1] < t) i++
    const span = time[i + 1] - time[i]
    const share = span > 0 ? Math.min(1, Math.max(0, (t - time[i]) / span)) : 0
    return values[i] + (values[i + 1] - values[i]) * share
  })
  return { time: times, values: sampled }
}

/**
 * The lowest and highest of `values` (Infinity and -Infinity when there are none). A loop, not
 * Math.min(...values): a square wave's edges give ngspice tens of thousands of time steps, more
 * arguments than a browser lets one call take.
 */
export function extent(values: Iterable<number>): { min: number; max: number } {
  let min = Infinity
  let max = -Infinity
  for (const value of values) {
    if (value < min) min = value
    if (value > max) max = value
  }
  return { min, max }
}

/** Max, min, peak-to-peak and time-weighted average of a waveform sampled at `time` (seconds, rising). */
export function measure(time: number[], volts: number[]): Measurements {
  const { min, max } = extent(volts)
  let area = 0
  for (let k = 1; k < time.length; k++) area += ((volts[k] + volts[k - 1]) / 2) * (time[k] - time[k - 1])
  const duration = time[time.length - 1] - time[0]
  return { max, min, peakToPeak: max - min, average: duration > 0 ? area / duration : volts[0] }
}

export interface BodeMeasurements {
  /** The highest gain, in dB, and where it is. */
  peakDecibels: number
  peakHertz: number
  /** Where the gain has fallen 3 dB below its peak, below and above it; missing when the sweep does not reach there. */
  lowCutoffHertz?: number
  highCutoffHertz?: number
}

/**
 * The peak of a frequency response and its -3 dB points, each read between the two sweep points
 * around it on the logarithmic frequency axis.
 */
export function measureBode(hertz: number[], decibels: number[]): BodeMeasurements {
  let peak = 0
  decibels.forEach((db, k) => {
    if (db > decibels[peak]) peak = k
  })
  const level = decibels[peak] - 3
  const crossing = (step: 1 | -1) => {
    for (let k = peak; k + step >= 0 && k + step < hertz.length; k += step) {
      const next = k + step
      if (decibels[next] > level) continue
      const share = (decibels[k] - level) / (decibels[k] - decibels[next])
      return 10 ** (Math.log10(hertz[k]) + share * (Math.log10(hertz[next]) - Math.log10(hertz[k])))
    }
    return undefined
  }
  const low = crossing(-1)
  const high = crossing(1)
  return {
    peakDecibels: decibels[peak],
    peakHertz: hertz[peak],
    ...(low === undefined ? {} : { lowCutoffHertz: low }),
    ...(high === undefined ? {} : { highCutoffHertz: high }),
  }
}
