import type { Schemas } from "@/api/client"

export type Side = "schematic" | "board"

/** One version of a design from one side, in the same form for both. Points are [x, y] in the units of the drawing. */
export interface Design {
  status: Schemas["DesignStatus"]
  drawing: Schemas["DrawingView"]
  parts: DesignPart[]
  nets: DesignNet[]
  partsNotOnBoard: string[]
}

export interface DesignPart {
  reference: string
  component: string
  value: string
  footprint: string | null
  /** The space of a symbol, [x, y, width, height]. A part on the board is as large as its body. */
  area: number[] | null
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
    area: part.area,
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
    area: null,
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
  }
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
