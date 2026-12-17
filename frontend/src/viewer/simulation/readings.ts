import type { Schemas } from "@/api/client"
import { quantity } from "@/viewer/simulation/quantity"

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

/** A reading as people read it. Not everything has a value at every moment. */
export const textOf = ({ value, unit, text }: NamedReading): string =>
  text ?? (value === null ? "–" : quantity(value, unit))
