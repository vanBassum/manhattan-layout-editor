import type { Schemas } from "@/api/client"
import { endsOf, nextName } from "@/bench/instruments/instruments"
import type { CircuitEdit } from "@/drafts/edits"

export type Supply = Schemas["Supply"]
export type SupplyKind = Schemas["SupplyKind"]
export type SupplyReading = Schemas["SupplyReading"]

/** What a DC source can keep: the one it is set to, while the other follows from the circuit. */
export const modes: {
  kind: SupplyKind
  name: string
  unit: string
  /** What it is set to when it comes on the bench, or is switched to this. */
  value: number
}[] = [
  { kind: "voltage", name: "Voltage", unit: "V", value: 5 },
  { kind: "current", name: "Current", unit: "A", value: 1e-3 },
]

export const modeOf = (kind: SupplyKind) => modes.find((m) => m.kind === kind)!

/** A new source, keeping a voltage, on the terminals of {@link endsOf}. */
export function newSupply(taken: string[], terminals: string[]): Supply | null {
  const ends = endsOf(terminals)
  return (
    ends && {
      name: nextName(taken, "V"),
      kind: "voltage",
      value: modeOf("voltage").value,
      formula: "",
      ...ends,
    }
  )
}

/** The same source keeping the other thing: at what that starts at, as its old value or formula means nothing there. */
export const inMode = (supply: Supply, kind: SupplyKind): Supply =>
  kind === supply.kind
    ? supply
    : { ...supply, kind, value: modeOf(kind).value, formula: "" }

export const setSupply = (supply: Supply): CircuitEdit => ({
  type: "set_supply",
  ...supply,
})

export const removeSupply = (name: string): CircuitEdit => ({
  type: "remove_supply",
  name,
})
