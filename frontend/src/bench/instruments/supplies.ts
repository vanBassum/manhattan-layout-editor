import type { Schemas } from "@/api/client"
import type { CircuitEdit } from "@/viewer/edits"

export type Supply = Schemas["Supply"]
export type SupplyKind = Schemas["SupplyKind"]
export type SupplyReading = Schemas["SupplyReading"]

/** Every instrument that can be put on the bench, in the order of the menu. */
export const instrumentKinds: {
  kind: SupplyKind
  name: string
  /** What its name starts with, as V1. */
  letter: string
  /** What it is set to when it comes on the bench. */
  value: number
  unit: string
}[] = [
  {
    kind: "voltage",
    name: "DC Voltage Source",
    letter: "V",
    value: 5,
    unit: "V",
  },
  {
    kind: "current",
    name: "DC Current Source",
    letter: "I",
    value: 1e-3,
    unit: "A",
  },
]

export const kindOf = (kind: SupplyKind) =>
  instrumentKinds.find((k) => k.kind === kind)!

/** The first free name for a new one: V1, V2 and so on. A part of the schematic keeps its own reference. */
export function nextName(kind: SupplyKind, taken: string[]): string {
  const { letter } = kindOf(kind)
  for (let n = 1; ; n++) {
    if (!taken.includes(`${letter}${n}`)) return `${letter}${n}`
  }
}

/**
 * A new supply on two terminals, so it can be measured at once: back to ground when there is a terminal for it, as on
 * a real bench, but any two will do. Null when there are not two terminals to connect it to.
 */
export function newSupply(
  kind: SupplyKind,
  taken: string[],
  terminals: string[]
): Supply | null {
  if (terminals.length < 2) return null
  const negative =
    terminals.find((terminal) => terminal.toUpperCase() === "GND") ??
    terminals[1]
  return {
    name: nextName(kind, taken),
    kind,
    value: kindOf(kind).value,
    positive: terminals.find((terminal) => terminal !== negative)!,
    negative,
  }
}

export const setSupply = (supply: Supply): CircuitEdit => ({
  type: "set_supply",
  ...supply,
})

export const removeSupply = (name: string): CircuitEdit => ({
  type: "remove_supply",
  name,
})
