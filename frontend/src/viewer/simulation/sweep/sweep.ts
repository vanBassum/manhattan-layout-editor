import type { Schemas } from "@/api/client"
import { stepOf } from "@/chart/layout"

export type SweepData = Schemas["SweepData"]
export type SweepAxis = Schemas["SweepAxisData"]
export type SweepChannel = Schemas["SweepChannelData"]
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

/** The settings of the bench that the sweep sets, as the targets of their edits. */
export const sweptBy = ({ x, traces }: SweepData): ReadonlySet<string> =>
  new Set(
    [x, traces].flatMap((axis) => {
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

/**
 * The two parameters in each other's place, over the same ranges. A curve needs a lot of points and the traces have to stay
 * apart, so a step that is of no use in its new place becomes another one.
 */
export function swapped({ x, traces, ...sweep }: SweepData): SweepData {
  if (!traces) {
    return { x, traces, ...sweep }
  }
  const count = ({ from, to, step }: SweepAxis) => (to - from) / step
  const withCount = (axis: SweepAxis, about: number) =>
    axis.to > axis.from
      ? { ...axis, step: stepOf((axis.to - axis.from) / about) }
      : axis
  return {
    ...sweep,
    x: count(traces) < 20 ? withCount(traces, 60) : traces,
    traces: count(x) > 12 ? withCount(x, 12) : x,
  }
}
