import type { Schemas } from "@/api/client"
import { percentage, quantity } from "@/components/quantity"
import { describePoint, pointOf } from "@/viewer/simulation/sweep/curves"
import type { SweepResult } from "@/viewer/simulation/sweep/sweep"

export type LimitKind = Schemas["LimitKind"]
export type LimitsView = Schemas["LimitsView"]
export type PartLimits = Schemas["PartLimits"]
export type LimitSet = Schemas["LimitSetData"]
export type LimitCheck = Schemas["LimitCheck"]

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
