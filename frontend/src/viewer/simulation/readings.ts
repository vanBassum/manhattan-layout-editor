import type { Schemas } from "@/api/client"
import { preciseQuantity, quantity } from "@/components/quantity"

/** A part or a net with what was measured of it. */
export type Thing = Schemas["MeasuredThing"]
type NamedReading = Schemas["NamedReading"]

/** What was measured of a part or a net. Of a trimmer those are its two halves, of a net with a source the source too. */
export const thingsOf = (
  things: Thing[],
  { part, net }: { part: string | null; net: string | null }
): Thing[] =>
  things.filter((thing) =>
    part === null
      ? thing.net !== null && thing.net === net
      : thing.part === part
  )

/** An amplitude with its phase, such as "802 mV ∠ 0.81 °". Only the amplitude of what has no phase. */
export const withPhase = (
  value: number,
  unit: string,
  phase: number | null | undefined,
  write = quantity
): string =>
  phase == null
    ? write(value, unit)
    : // Never "-0".
      `${write(value, unit)} ∠ ${write(Number(phase.toFixed(2)) + 0, "°")}`

/** A reading for who points at it. Not everything has a value at every moment. */
export const textOf = ({ value, unit, phase }: NamedReading): string =>
  value === null ? "–" : withPhase(value, unit, phase, preciseQuantity)
