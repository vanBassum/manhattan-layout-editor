import type { Schemas } from "@/api/client"
import { stepOf } from "@/chart/layout"

export type SweepData = Schemas["SweepData"]
export type SweepAxis = Schemas["SweepAxisData"]
export type SweepChannel = Schemas["ChannelData"]
export type SweepOption = Schemas["SweepOption"]
export type SweepSetup = Schemas["SweepSetup"]
export type SweepResult = Schemas["SweepResult"]

type Parameter = Pick<SweepAxis, "kind" | "subject" | "opposite">

export const keyOf = ({ kind, subject, opposite }: Parameter) =>
  [kind, subject ?? "", opposite ?? ""].join("|")

const suffixes: Record<SweepAxis["kind"], string> = {
  trimmer: " · Position",
  temperature: "",
  supply: " · Symmetrical",
  voltage: " · Voltage",
  current: " · Current",
  resistance: " · Resistance",
  capacitance: " · Capacitance",
  inductance: " · Inductance",
  signalVoltage: " · Amplitude",
  signalCurrent: " · Amplitude",
  signalFrequency: " · Frequency",
  signalEdge: " · Edge time",
  signalWidth: " · Width",
  signalDelay: " · Delay",
}

export const nameOf = (parameter: Parameter) =>
  parameter.kind === "temperature"
    ? "Temperature"
    : [parameter.subject, parameter.opposite].filter(Boolean).join(" / ") +
      suffixes[parameter.kind]

/** A parameter with the range to start from. */
export const axisOf = (
  { kind, subject, opposite, from, to, step, traceStep }: SweepOption,
  use: "x" | "traces"
): SweepAxis => ({
  kind,
  subject,
  opposite,
  from,
  to,
  step: use === "x" ? step : traceStep,
})

/** The settings of the bench that these parameters set, as the targets of their edits. */
export const sweptBy = (
  ...axes: (SweepAxis | null | undefined)[]
): ReadonlySet<string> =>
  new Set(
    axes.flatMap((axis) => {
      switch (axis?.kind) {
        case "temperature":
          return ["set_temperature"]
        case "trimmer":
          return [`set_trimmer ${axis.subject}`]
        case "voltage":
        case "supply":
          return [axis.subject, axis.opposite]
            .filter((net) => net != null)
            .map((net) => `set_source ${net}`)
        default:
          return []
      }
    })
  )

/** A channel as people read it, such as "|Ic(Q2)|". */
export const titleOf = ({ reading, isAbsolute }: SweepChannel) =>
  isAbsolute ? `|${reading}|` : reading

/** The current of a PNP is below 0. To compare it with an NPN, only its size counts. */
export const isCollector = (reading: string) => reading.startsWith("Ic(")

/** An axis as a swap left it. It counts as long as nobody changed the axis since. */
export interface SwappedAxis {
  axis: SweepAxis
  /** What its step was before. */
  step: number
  /** Whether the swap gave it back the step from before another swap. */
  isRestored: boolean
}

const isSameAxis = (a: SweepAxis, b: SweepAxis) =>
  keyOf(a) === keyOf(b) &&
  a.from === b.from &&
  a.to === b.to &&
  a.step === b.step &&
  (a.points ?? null) === (b.points ?? null)

const before = (axis: SweepAxis, memory: SwappedAxis[]) =>
  memory.find((other) => isSameAxis(other.axis, axis))

/** The step that a swap took away from this axis. Null when it left the step alone, or when somebody changed the axis since. */
export function stepBeforeSwap(
  axis: SweepAxis | null | undefined,
  memory: SwappedAxis[]
): number | null {
  const swap = axis && before(axis, memory)
  return !swap || swap.isRestored || swap.step === axis.step ? null : swap.step
}

/**
 * The two parameters in each other's place, over the same ranges. A curve needs a lot of points and the traces have to stay
 * apart, so a step that is of no use in its new place becomes another one. Swapping again gives back the step it had.
 */
export function swapped(
  { x, traces, ...sweep }: SweepData,
  memory: SwappedAxis[]
): { sweep: SweepData; memory: SwappedAxis[] } {
  if (!traces) {
    return { sweep: { x, traces, ...sweep }, memory }
  }
  const next: SwappedAxis[] = []
  const placed = (axis: SweepAxis, isUsable: boolean, about: number) => {
    // Who chose a number of points, gets that number.
    if (axis.points != null) {
      next.push({ axis, step: axis.step, isRestored: false })
      return axis
    }
    const earlier = before(axis, memory)
    const step =
      earlier?.step ??
      (isUsable || axis.to <= axis.from
        ? axis.step
        : stepOf((axis.to - axis.from) / about))
    next.push({
      axis: { ...axis, step },
      step: axis.step,
      isRestored: earlier !== undefined && !earlier.isRestored,
    })
    return { ...axis, step }
  }
  const count = ({ from, to, step, points }: SweepAxis) =>
    points != null ? points - 1 : (to - from) / step
  return {
    sweep: {
      ...sweep,
      x: placed(traces, count(traces) >= 20, 60),
      traces: placed(x, count(x) <= 12, 12),
    },
    memory: next,
  }
}
