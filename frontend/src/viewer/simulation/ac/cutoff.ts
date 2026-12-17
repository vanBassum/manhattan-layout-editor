import type { Schemas } from "@/api/client"
import type { AcResult } from "@/viewer/simulation/ac/ac"

type CutoffReference = Schemas["CutoffReference"]

/** What the −3 dB points are measured from. The browser remembers it: it says nothing about the circuit. */
export interface CutoffChoice {
  from: "off" | "frequency" | "highest"
  /** Also kept while it is not in use. */
  hertz: number
}

export const noCutoff: CutoffChoice = { from: "off", hertz: 1000 }

/** What to ask of the backend. Null for no −3 dB points. */
export const referenceOf = ({
  from,
  hertz,
}: CutoffChoice): CutoffReference | null =>
  from === "off" ? null : { hertz: from === "highest" ? null : hertz }

/** Whether the −3 dB points of a result are those that are asked for now. */
export const hasCutoff = (
  { cutoff }: AcResult,
  reference: CutoffReference | null
) =>
  reference === null ||
  (cutoff !== null && (cutoff.hertz ?? null) === (reference.hertz ?? null))
