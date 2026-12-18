import type { Schemas } from "@/api/client"
import { quantity } from "@/components/quantity"
import type { SweepAxis } from "@/viewer/simulation/sweep/sweep"

export type TransientData = Schemas["TransientData"]
export type TransientSetup = Schemas["TransientSetupView"]
export type TransientResult = Schemas["TransientResult"]
export type TransientTrace = Schemas["TransientTrace"]
export type TransientCurve = Schemas["TransientCurve"]
export type Signal = Schemas["SignalData"]
export type Waveform = Schemas["WaveformData"]
export type SignalOption = Schemas["SignalOption"]

export type WaveformType = Waveform["type"]

export const waveformNames: Record<WaveformType, string> = {
  sine: "Sine",
  pulse: "Pulse",
  square: "Square",
  triangle: "Triangle",
  step: "Step",
}

/** Something to set of a signal. A level is in the unit of its source, and a peak is a level that goes both ways. */
export interface WaveformField {
  key: string
  name: string
  /** In full, for who cannot see what is around it. */
  label: string
  unit: "level" | "peak" | "s" | "Hz" | "°" | "%"
}

const field = (
  key: string,
  name: string,
  unit: WaveformField["unit"],
  label = name
): WaveformField => ({ key, name, unit, label })

const delay = field("delay", "Delay", "s")
const levels = [field("low", "Low", "level"), field("high", "High", "level")]
const frequency = field("hertz", "Frequency", "Hz")

/** In the order in which they are read, one below the other. */
export const fieldsOf: Record<WaveformType, WaveformField[]> = {
  sine: [
    field("amplitude", "Amplitude", "peak"),
    field("offset", "Offset", "level"),
    frequency,
    field("phase", "Phase", "°"),
    delay,
  ],
  pulse: [
    ...levels,
    field("rise", "Rise", "s"),
    field("fall", "Fall", "s"),
    field("width", "Width", "s"),
    field("period", "Period", "s"),
    delay,
  ],
  square: [
    ...levels,
    frequency,
    field("dutyCycle", "Duty cycle", "%"),
    field("rise", "Rise", "s"),
    field("fall", "Fall", "s"),
    delay,
  ],
  triangle: [
    ...levels,
    frequency,
    field("symmetry", "Rising", "%", "Part of the period that it rises"),
    delay,
  ],
  step: [
    field("from", "From", "level"),
    field("to", "To", "level"),
    field("rise", "Rise", "s"),
    delay,
  ],
}

/** The fields of a signal that a parameter sets. The levels go up and down around their middle. */
const fieldsSetBy: Partial<Record<SweepAxis["kind"], string[]>> = {
  signalVoltage: ["amplitude", "low", "high", "to"],
  signalCurrent: ["amplitude", "low", "high", "to"],
  signalFrequency: ["hertz", "period"],
  signalEdge: ["rise", "fall"],
  signalWidth: ["width"],
  signalDelay: ["delay"],
}

/** The fields that get their value from the traces in place of what is filled in. */
export const fieldsSweptBy = (
  traces: SweepAxis | null | undefined,
  { subject }: Signal
): string[] =>
  traces?.subject === subject ? (fieldsSetBy[traces.kind] ?? []) : []

/** A sweep of a source with a signal changes less than somebody may think. Null when there is nothing to say. */
export function noteOnSweep(
  traces: SweepAxis | null | undefined,
  signals: Signal[]
): string | null {
  if (
    traces?.kind !== "voltage" &&
    traces?.kind !== "supply" &&
    traces?.kind !== "current"
  ) {
    return null
  }
  const signal = signals.find(
    ({ subject, waveform }) =>
      waveform && (subject === traces.subject || subject === traces.opposite)
  )
  return signal
    ? `This changes ${signal.subject} before t = 0 only: its signal stays as it is. For that, choose one of its parameters under Signals.`
    : null
}

/** What the backend takes for a field that is left out. */
const defaults: Record<string, number> = { dutyCycle: 50, symmetry: 50 }

export const valueOf = (waveform: Waveform, key: string): number =>
  (waveform as unknown as Record<string, number>)[key] ?? defaults[key] ?? 0

export const withValue = (
  waveform: Waveform,
  key: string,
  value: number
): Waveform => ({ ...waveform, [key]: value })

export const unitOfSource = ({ kind }: Pick<Signal, "kind">) =>
  kind === "voltage" ? "V" : "A"

export const keyOfSource = ({
  kind,
  subject,
}: Pick<Signal, "kind" | "subject">) => `${kind} ${subject}`

/** A signal in a few words, such as "Pulse, -5 V to 5 V". */
export function describe(waveform: Waveform, unit: string): string {
  const [low, high] =
    waveform.type === "sine"
      ? [
          waveform.offset - waveform.amplitude,
          waveform.offset + waveform.amplitude,
        ]
      : waveform.type === "step"
        ? [waveform.from, waveform.to]
        : [waveform.low, waveform.high]
  return `${waveformNames[waveform.type]}, ${quantity(low, unit)} to ${quantity(high, unit)}`
}

/** The curve of a reading in one trace. Undefined when it was not measured or is not valid. */
export const curveOf = (
  { readings, curves }: TransientResult,
  reading: string,
  trace: number
) =>
  curves[trace]?.curves[readings.findIndex((each) => each.reading === reading)]

/** Whether the result has everything that the channels look at, valid or not. */
export const hasAll = (
  { readings }: TransientResult,
  channels: Schemas["ChannelData"][]
) =>
  channels.every(({ reading }) =>
    readings.some((each) => each.reading === reading)
  )
