import type { Schemas } from "@/api/client"

export type Side = "schematic" | "board"

/** What can be drawn of a design. A simulation is the schematic with what was measured in it. */
export type DrawingName = Side | "simulation"

/** A stretch of wire without a branch, with what was measured of it. */
export type WireStretch = Schemas["MeasuredStretch"]

/** One version of a design from one side, in the same form for both. Points are [x, y] in the units of the drawing. */
export interface Design {
  status: Schemas["DesignStatus"]
  drawing: Schemas["DrawingView"]
  parts: DesignPart[]
  nets: DesignNet[]
  partsNotOnBoard: string[]
  /** Those that are missing on the board until their footprint is chosen. */
  partsWithoutFootprint: string[]
  /** Null for a schematic. */
  board: BoardFacts | null
}

/** In mm. */
export interface BoardFacts {
  isolation: number
  /** Of everything with copper together: width and height. Null without copper. */
  size: [number, number] | null
}

export interface DesignPart {
  reference: string
  component: string
  value: string
  footprint: string | null
  /** Whether its footprint still has to be chosen. */
  needsFootprint: boolean
  /** The space of a symbol, [x, y, width, height]. A part on the board is as large as its body. */
  area: number[] | null
  /** Where it lies on the board, in mm and degrees. Null in a schematic. */
  placement: { x: number; y: number; rotation: number } | null
  pins: DesignPin[]
}

export interface DesignPin {
  number: string
  name: string | null
  net: string | null
  /** Where the lead leaves the body, if there is one to see. */
  from: number[] | null
  /** Where it connects. */
  at: number[]
}

export interface DesignNet {
  name: string
  pins: { part: string; pin: string }[]
}

export function designOfSchematic(
  view: Schemas["SchematicView"],
  drawing: Schemas["DrawingView"]
): Design {
  const parts = view.parts.map((part) => ({
    reference: part.reference,
    component: part.component,
    value: part.value,
    footprint: part.footprint,
    needsFootprint: part.needsFootprint,
    area: part.area,
    placement: null,
    pins: part.pins.map((pin) => ({
      number: pin.number,
      name: pin.name,
      net: pin.net,
      from: null,
      at: [pin.x, pin.y],
    })),
  }))
  return {
    status: view.status,
    drawing,
    parts,
    nets: netsOf(parts, drawing),
    partsNotOnBoard: [],
    partsWithoutFootprint: parts
      .filter((part) => part.needsFootprint)
      .map((part) => part.reference),
    board: null,
  }
}

export function designOfBoard(
  view: Schemas["BoardView"],
  drawing: Schemas["DrawingView"]
): Design {
  const parts = view.parts.map((part) => ({
    reference: part.reference,
    component: part.component,
    value: part.value,
    footprint: part.footprint,
    needsFootprint: false,
    area: null,
    placement: { x: part.x, y: part.y, rotation: part.rotation },
    pins: part.leads.map((lead) => ({
      number: lead.pin,
      name: lead.name,
      net: lead.net,
      from: lead.from,
      at: lead.to,
    })),
  }))
  return {
    status: view.status,
    drawing,
    parts,
    nets: netsOf(parts, drawing),
    partsNotOnBoard: view.partsNotOnBoard,
    partsWithoutFootprint: view.partsWithoutFootprint,
    board: { isolation: view.isolation, size: sizeOf(view.islands) },
  }
}

function sizeOf(islands: Schemas["BoardIsland"][]): [number, number] | null {
  const rects = islands.flatMap((island) => island.rects)
  if (rects.length === 0) {
    return null
  }
  const spread = (from: number, length: number) =>
    Math.max(...rects.map((rect) => rect[from] + rect[length])) -
    Math.min(...rects.map((rect) => rect[from]))
  return [spread(0, 2), spread(1, 3)]
}

const byName = new Intl.Collator("en", { numeric: true }).compare

/** A net can be drawn without a pin on it, such as copper that nothing reaches. */
function netsOf(
  parts: DesignPart[],
  drawing: Schemas["DrawingView"]
): DesignNet[] {
  const nets = new Map<string, DesignNet["pins"]>()
  for (const { net } of drawing.items) {
    if (net !== null) {
      nets.set(net, [])
    }
  }
  for (const part of parts) {
    for (const { net, number } of part.pins) {
      if (net !== null) {
        nets.set(net, [
          ...(nets.get(net) ?? []),
          { part: part.reference, pin: number },
        ])
      }
    }
  }
  return [...nets]
    .map(([name, pins]) => ({ name, pins }))
    .sort((a, b) => byName(a.name, b.name))
}
