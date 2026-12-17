import { preciseQuantity, quantity } from "@/components/quantity"
import type { TransientCurve } from "@/viewer/simulation/transient/transient"

/** One of the things that are measured of every curve. The backend does that, of every step. */
export interface MeasurementKind {
  /** In a few letters, to stand before its value. */
  name: string
  /** In full. */
  title: string
  /** Null: that of the reading. */
  unit: "Hz" | "s" | "%" | null
  of: (curve: TransientCurve) => number | null | undefined
}

export const measurementKinds = {
  peakToPeak: {
    name: "Vpp",
    title: "Peak to peak",
    unit: null,
    of: ({ measurements }) => measurements?.peakToPeak,
  },
  max: {
    name: "Max",
    title: "Highest",
    unit: null,
    of: ({ max }) => max?.value,
  },
  min: {
    name: "Min",
    title: "Lowest",
    unit: null,
    of: ({ min }) => min?.value,
  },
  mean: {
    name: "Mean",
    title: "Mean",
    unit: null,
    of: ({ measurements }) => measurements?.mean,
  },
  rms: {
    name: "RMS",
    title: "RMS",
    unit: null,
    of: ({ measurements }) => measurements?.rms,
  },
  hertz: {
    name: "Frequency",
    title: "Frequency",
    unit: "Hz",
    of: ({ measurements }) => measurements?.hertz,
  },
  period: {
    name: "Period",
    title: "Period",
    unit: "s",
    of: ({ measurements }) => measurements?.period,
  },
  dutyCycle: {
    name: "Duty",
    title: "Duty cycle",
    unit: "%",
    of: ({ measurements }) => measurements?.dutyCycle,
  },
  rise: {
    name: "Rise",
    title: "Rise time, 10 to 90 %",
    unit: "s",
    of: ({ measurements }) => measurements?.rise,
  },
  fall: {
    name: "Fall",
    title: "Fall time, 90 to 10 %",
    unit: "s",
    of: ({ measurements }) => measurements?.fall,
  },
  overshoot: {
    name: "Overshoot",
    title: "Overshoot",
    unit: "%",
    of: ({ measurements }) => measurements?.overshoot,
  },
  undershoot: {
    name: "Undershoot",
    title: "Undershoot",
    unit: "%",
    of: ({ measurements }) => measurements?.undershoot,
  },
} satisfies Record<string, MeasurementKind>

export type MeasurementName = keyof typeof measurementKinds

/** What somebody wants to see measured, and of which reading. */
export interface ChosenMeasurement {
  reading: string
  kind: MeasurementName
}

/** For who did not choose yet. */
export const usual: MeasurementName[] = [
  "peakToPeak",
  "hertz",
  "rise",
  "fall",
  "overshoot",
]

/** A peak to peak is only of volts by that name. */
const nameOf = (kind: MeasurementName, unit: string) =>
  kind === "peakToPeak"
    ? `${{ A: "I", W: "P" }[unit] ?? "V"}pp`
    : measurementKinds[kind].name

/** The value, or the lowest and the highest when there are several curves. With a dash where it has no meaning. */
export function describeMeasurement(
  kind: MeasurementName,
  curves: (TransientCurve | undefined)[],
  unitOfReading: string
): { name: string; text: string; precise: string } {
  const { of, unit } = measurementKinds[kind]
  const name = nameOf(kind, unitOfReading)
  const values = curves.flatMap((curve) => (curve && of(curve)) ?? [])
  if (values.length === 0) {
    return { name, text: "–", precise: "It has none" }
  }
  const ends = [...new Set([Math.min(...values), Math.max(...values)])]
  const say = (write: (value: number, unit: string) => string) =>
    [...new Set(ends.map((value) => write(value, unit ?? unitOfReading)))].join(
      " – "
    )
  return {
    name,
    // A hundredth of a percent says nothing, and looks as if it did.
    text: say((value, unit) =>
      unit === "%" ? `${Number(value.toFixed(1))} %` : quantity(value, unit)
    ),
    precise: say(preciseQuantity),
  }
}
