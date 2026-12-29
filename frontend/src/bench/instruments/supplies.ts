import type { Schemas } from "@/api/client"
import type { CircuitEdit } from "@/viewer/edits"

export type Supply = Schemas["Supply"]
export type SupplyKind = Schemas["SupplyKind"]
export type SupplyReading = Schemas["SupplyReading"]

/** Every instrument that can be put on the bench, in the order of the menu. */
export const instruments = [
  "DC Source",
  "Multimeter",
  "Plotter",
  "Sweeper",
  "Temperature Chamber",
] as const

export type Instrument = (typeof instruments)[number]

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

/** The first free name for a new instrument: V1, V2 and so on. A part of the schematic keeps its own reference. */
export function nextName(taken: string[], prefix = "V"): string {
  for (let n = 1; ; n++) {
    if (!taken.includes(`${prefix}${n}`)) return `${prefix}${n}`
  }
}

/**
 * Two terminals for a new instrument, so it can be used at once: back to ground when there is a terminal for it, as on
 * a real bench, but any two will do. Null when there are not two terminals to connect it to.
 */
export function endsOf(
  terminals: string[]
): { positive: string; negative: string } | null {
  if (terminals.length < 2) return null
  const negative =
    terminals.find((terminal) => terminal.toUpperCase() === "GND") ??
    terminals[1]
  return {
    positive: terminals.find((terminal) => terminal !== negative)!,
    negative,
  }
}

/** A new source, keeping a voltage, on the terminals of {@link endsOf}. */
export function newSupply(taken: string[], terminals: string[]): Supply | null {
  const ends = endsOf(terminals)
  return (
    ends && {
      name: nextName(taken),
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
