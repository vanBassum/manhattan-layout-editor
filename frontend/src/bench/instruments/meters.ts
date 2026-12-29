import type { Schemas } from "@/api/client"
import { endsOf, nextName } from "@/bench/instruments/instruments"
import type { CircuitEdit } from "@/drafts/edits"

export type Meter = Schemas["Meter"]
export type MeterReading = Schemas["MeterReading"]

/** A new multimeter, M1, M2 and so on, on the terminals of {@link endsOf}. */
export function newMeter(taken: string[], terminals: string[]): Meter | null {
  const ends = endsOf(terminals)
  return ends && { name: nextName(taken, "M"), ...ends }
}

export const setMeter = (meter: Meter): CircuitEdit => ({
  type: "set_meter",
  ...meter,
})

export const removeMeter = (name: string): CircuitEdit => ({
  type: "remove_meter",
  name,
})
