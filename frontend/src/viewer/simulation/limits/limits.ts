import type { Schemas } from "@/api/client"
import { percentage, preciseQuantity, quantity } from "@/components/quantity"
import { describePoint, pointOf } from "@/viewer/simulation/sweep/curves"
import type { SweepResult } from "@/viewer/simulation/sweep/sweep"
import { rowOf } from "@/viewer/simulation/channels/channelChart"
import type { TransientResult } from "@/viewer/simulation/transient/transient"

export type LimitKind = Schemas["LimitKind"]
export type LimitsView = Schemas["LimitsView"]
export type PartLimits = Schemas["PartLimits"]
export type LimitSet = Schemas["LimitSetData"]
export type LimitCheck = Schemas["LimitCheck"]
export type TransientLimitCheck = Schemas["TransientLimitCheck"]

/** As people say it, and as a datasheet calls it. */
export const kinds: Record<
  LimitKind,
  { name: string; symbol: string; unit: "V" | "A" | "W" }
> = {
  collectorEmitterVoltage: {
    name: "Collector–emitter",
    symbol: "VCEO",
    unit: "V",
  },
  collectorBaseVoltage: { name: "Collector–base", symbol: "VCBO", unit: "V" },
  emitterBaseVoltage: { name: "Emitter–base", symbol: "VEBO", unit: "V" },
  collectorCurrent: { name: "Collector current", symbol: "IC", unit: "A" },
  baseCurrent: { name: "Base current", symbol: "IB", unit: "A" },
  reverseVoltage: { name: "Reverse voltage", symbol: "VR", unit: "V" },
  forwardCurrent: { name: "Forward current", symbol: "IF", unit: "A" },
  voltage: { name: "Voltage", symbol: "Vmax", unit: "V" },
  wiperCurrent: { name: "Wiper current", symbol: "Iw", unit: "A" },
  power: { name: "Power", symbol: "Ptot", unit: "W" },
  peakCollectorCurrent: {
    name: "Collector current, peak",
    symbol: "ICM",
    unit: "A",
  },
  peakBaseCurrent: { name: "Base current, peak", symbol: "IBM", unit: "A" },
  peakForwardCurrent: {
    name: "Forward current, peak",
    symbol: "IFRM",
    unit: "A",
  },
}

/** Whether it is only for a pulse: at rest there are none. */
export const isPeak = (kind: LimitKind) => kind.startsWith("peak")

/** Short, for in a graph, such as "Q1" for its power and "Q1 VCEO" for anything else. */
export const nameOfLimit = ({
  part,
  kind,
}: Pick<LimitCheck, "part" | "kind">) =>
  kind === "power" ? part : `${part} ${kinds[kind].symbol}`

/** Such as "power 759 mW, 750 mW allowed". */
export const tooMuch = (
  { kind, unit }: Pick<LimitCheck, "kind" | "unit">,
  { actual, allowed }: Pick<LimitCheck, "actual" | "allowed">,
  upTo = ""
) =>
  `${kinds[kind].name.toLowerCase()} ${upTo}${quantity(actual, unit)}, ${quantity(allowed, unit)} allowed`

/** Such as "power 1.42 W on average, 1.25 W allowed". */
export const tooMuchOverTime = (check: TransientLimitCheck, upTo = "") =>
  check.isAverage
    ? `${kinds[check.kind].name.toLowerCase()} ${quantity(check.actual, check.unit)} on average, ${quantity(check.allowed, check.unit)} allowed`
    : tooMuch(check, check, upTo)

/** How much of a limit is used, such as "61 %". */
export const shareOf = ({ share, outcome }: LimitCheck) =>
  share === null
    ? outcome === "exceeded"
      ? "nothing allowed"
      : ""
    : percentage(share)

/** A line about a part, for a list. */
export interface LimitLine {
  part: string
  text: string
}

/** What is exceeded, or cannot be said, in the one measurement or in the sweep that is looked at. */
export interface LimitFindings {
  exceeded: LimitLine[]
  unknown: LimitLine[]
}

export const findingsOfPoint = ({
  exceeded,
  unknown,
}: Schemas["LimitSummary"]): LimitFindings => ({
  exceeded: exceeded.map((check) => ({
    part: check.part,
    text: tooMuch(check, check),
  })),
  unknown: unknown.map(({ part, kind, reason }) => ({
    part,
    text: `${kinds[kind].name.toLowerCase()}: ${reason}`,
  })),
})

/** Of a sweep: each limit once, at its worst point. */
export const findingsOfSweep = (result: SweepResult): LimitFindings => ({
  exceeded: result.limits.exceeded.map((limit) => {
    // Nothing allowed at all is the worst there is.
    const worst = limit.ranges.reduce((a, b) =>
      b.actual * a.allowed > a.actual * b.allowed ? b : a
    )
    return {
      part: limit.part,
      text: `${tooMuch(limit, worst)}, at ${describePoint(result, pointOf(result, worst.worst))}`,
    }
  }),
  unknown: result.limits.unknown.map(({ part, kind, reason }) => ({
    part,
    text: `${kinds[kind].name.toLowerCase()}: ${reason}`,
  })),
})

/** Of a measurement over the time: each limit once, for the trace with the most. */
export function findingsOfTransient({
  limits,
  traces,
}: TransientResult): LimitFindings | null {
  if (!limits) {
    return null
  }
  const worst = new Map<string, TransientLimitCheck>()
  for (const check of limits.exceeded) {
    const key = `${check.part} ${check.kind}`
    const other = worst.get(key)
    if (!other || check.actual * other.allowed > other.actual * check.allowed) {
      worst.set(key, check)
    }
  }
  return {
    exceeded: [...worst.values()].map((check) => ({
      part: check.part,
      text: [
        tooMuchOverTime(check),
        !check.isAverage && `at ${preciseQuantity(check.seconds, "s")}`,
        check.times > 1 && `${check.times} times`,
        traces &&
          `${traces.name} ${rowOf(traces.values[check.trace], traces.unit)}`,
      ]
        .filter(Boolean)
        .join(", "),
    })),
    unknown: limits.unknown.map(({ part, kind, reason }) => ({
      part,
      text: `${kinds[kind].name.toLowerCase()}: ${reason}`,
    })),
  }
}

/** How a part stands in one trace. Of what is not exceeded there is only the trace with the most. */
export function checksInTrace(
  { limits }: TransientResult,
  trace: number,
  part: string
): TransientLimitCheck[] {
  const exceeded =
    limits?.exceeded.filter(
      (check) => check.part === part && check.trace === trace
    ) ?? []
  return [
    ...exceeded,
    ...[...(limits?.unknown ?? []), ...(limits?.within ?? [])].filter(
      (check) =>
        check.part === part && !exceeded.some(({ kind }) => kind === check.kind)
    ),
  ]
}
