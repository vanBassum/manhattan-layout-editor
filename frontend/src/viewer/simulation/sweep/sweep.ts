import type { Schemas } from "@/api/client"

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
