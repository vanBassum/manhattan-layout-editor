import type { Design, DesignPart, DesignPin } from "@/viewer/design"

/** What the user picked. Only names, so it outlives a new version of the design. */
export type Selection =
  | { kind: "part"; part: string }
  | { kind: "pin"; part: string; pin: string }
  | { kind: "net"; net: string }

/** The parts of the design that a selection is about. */
export interface Selected {
  selection: Selection
  part: DesignPart | null
  pin: DesignPin | null
  net: string | null
}

/** Null when nothing is selected, or when it is not in this design. */
export function findSelected(
  design: Design,
  selection: Selection | null
): Selected | null {
  if (selection === null) {
    return null
  }
  if (selection.kind === "net") {
    return design.nets.some((net) => net.name === selection.net)
      ? { selection, part: null, pin: null, net: selection.net }
      : null
  }
  const part = design.parts.find((p) => p.reference === selection.part)
  if (!part) {
    return null
  }
  if (selection.kind === "part") {
    return { selection, part, pin: null, net: null }
  }
  const pin = part.pins.find((p) => p.number === selection.pin)
  return pin ? { selection, part, pin, net: pin.net } : null
}
