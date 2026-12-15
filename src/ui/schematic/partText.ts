import { boundsOf, rotatePoint } from '../../model/geometry'
import { labelDirection, type PlacedPart } from '../../model/schematic'
import type { BuiltComponent, NetLabel, Point, Rect, SchematicPlacement, SymbolGraphic, Wire } from '../../model/types'

// Where a part's reference and value go when nobody moved them: beside the part's body, on the
// first side where they cover no wire, no other part and no other text. The symbol's own label spot
// says which side is tried first.

/** The font size of a part's reference and value, in mm, as .sch-ref and .sch-value set it. */
const PART_TEXT_SIZE = 1.8
/** The value's baseline lies this far below the reference's, in mm. */
export const VALUE_LINE = 2
/** Roughly how wide one character is, as part of the font size: wide enough for a bold reference. */
const CHAR_WIDTH = 0.62
/** The gap between a part's body and its text, in mm. */
const TEXT_GAP = 0.6
/** Half the thickness a wire counts as when text must stay off it, in mm. */
const WIRE_HALF = 0.3
/** The font size of a net label's name, in mm, as .sch-net sets it. */
const NET_TEXT_SIZE = 1.6

const textWidth = (text: string, size: number) => text.length * size * CHAR_WIDTH

/** The box a part's reference and value cover, with the reference's baseline starting at `at`. */
export function partTextBox(at: Point, component: BuiltComponent): Rect {
  const w = Math.max(textWidth(component.ref, PART_TEXT_SIZE), textWidth(component.value, PART_TEXT_SIZE))
  const ascent = PART_TEXT_SIZE * 0.8
  const descent = PART_TEXT_SIZE * 0.25
  return { x: at.x, y: at.y - ascent, w, h: ascent + VALUE_LINE + descent }
}

function graphicPoints(graphic: SymbolGraphic): Point[] {
  switch (graphic.type) {
    case 'line':
    case 'polygon':
      return graphic.points.map(([x, y]) => ({ x, y }))
    case 'rect':
      return [
        { x: graphic.x, y: graphic.y },
        { x: graphic.x + graphic.w, y: graphic.y + graphic.h },
      ]
    case 'circle':
      return [
        { x: graphic.x - graphic.r, y: graphic.y - graphic.r },
        { x: graphic.x + graphic.r, y: graphic.y + graphic.r },
      ]
    case 'text':
      // A mark such as an electrolytic's + is about 2 mm tall and sits on its baseline.
      return [
        { x: graphic.x - 1, y: graphic.y - 1.6 },
        { x: graphic.x + 1, y: graphic.y + 0.4 },
      ]
  }
}

const pointsBox = (points: Point[]): Rect => boundsOf(points.map((p) => ({ ...p, w: 0, h: 0 })))!

/** The box a part's drawing covers on the schematic, its pin ends included. */
export function partBodyBox(component: BuiltComponent, placement: SchematicPlacement): Rect {
  const mirror = placement.mirrored ? -1 : 1
  const points = component.symbol.graphics.flatMap(graphicPoints).concat(component.symbol.pins)
  const placed = points.map((p) => {
    const turned = rotatePoint({ x: p.x * mirror, y: p.y }, placement.rotation)
    return { x: placement.x + turned.x, y: placement.y + turned.y }
  })
  return pointsBox(placed)
}

/** Roughly the box a net label covers: its symbol and its name, on the side of the point it is drawn. */
export function labelBox(label: NetLabel, direction: Point): Rect {
  const w = textWidth(label.name, NET_TEXT_SIZE) + 1
  const turn = (box: Rect) => {
    const corners = [rotatePoint({ x: box.x, y: box.y }, label.rotation ?? 0), rotatePoint({ x: box.x + box.w, y: box.y + box.h }, label.rotation ?? 0)]
    return pointsBox(corners.map((c) => ({ x: label.x + c.x, y: label.y + c.y })))
  }
  // As LabelMark draws them: ground points down at rotation 0 with its name below, power up with its name above.
  if (label.symbol === 'ground') return turn({ x: -Math.max(1.8, w / 2), y: 0, w: Math.max(3.6, w), h: 6.4 })
  if (label.symbol === 'power') return turn({ x: -Math.max(1.8, w / 2), y: -5.2, w: Math.max(3.6, w), h: 5.2 })
  const h = NET_TEXT_SIZE * 1.6
  if (direction.x > 0) return { x: label.x, y: label.y - h / 2, w: w + 2, h }
  if (direction.x < 0) return { x: label.x - w - 2, y: label.y - h / 2, w: w + 2, h }
  if (direction.y > 0) return { x: label.x - w / 2, y: label.y, w, h: h + 3 }
  return { x: label.x - w / 2, y: label.y - h - 3, w, h: h + 3 }
}

/** A wire as the thin box text must stay off. */
export const wireBox = (w: Wire): Rect => ({
  x: Math.min(w.x1, w.x2) - WIRE_HALF,
  y: Math.min(w.y1, w.y2) - WIRE_HALF,
  w: Math.abs(w.x2 - w.x1) + 2 * WIRE_HALF,
  h: Math.abs(w.y2 - w.y1) + 2 * WIRE_HALF,
})

export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

type Side = 'right' | 'left' | 'above' | 'below'

/** The sides to try, the one the symbol's own label spot points to first, then its opposite. */
function sidesInOrder(component: BuiltComponent, placement: SchematicPlacement): Side[] {
  const spot = rotatePoint({ x: component.symbol.label.x * (placement.mirrored ? -1 : 1), y: component.symbol.label.y }, placement.rotation)
  if (Math.abs(spot.x) > Math.abs(spot.y)) return spot.x > 0 ? ['right', 'left', 'above', 'below'] : ['left', 'right', 'above', 'below']
  return spot.y < 0 ? ['above', 'below', 'right', 'left'] : ['below', 'above', 'right', 'left']
}

/** Where the reference's baseline starts for the text to sit on `side` of `body`. */
function textStartBeside(body: Rect, side: Side, size: Rect): Point {
  // `size` is the text's box with its baseline start at 0,0: its y is how far the box reaches above.
  const top = (y: number) => y - size.y
  switch (side) {
    case 'right':
      return { x: body.x + body.w + TEXT_GAP, y: top(body.y + body.h / 2 - size.h / 2) }
    case 'left':
      return { x: body.x - TEXT_GAP - size.w, y: top(body.y + body.h / 2 - size.h / 2) }
    case 'above':
      return { x: body.x + body.w / 2 - size.w / 2, y: top(body.y - TEXT_GAP - size.h) }
    case 'below':
      return { x: body.x + body.w / 2 - size.w / 2, y: top(body.y + body.h + TEXT_GAP) }
  }
}

/**
 * Where each part's reference starts, in mm on the schematic: where it was moved to, else beside the
 * body on the first side that covers nothing, else on the side that covers least.
 */
export function partTextPlaces(parts: PlacedPart[], wires: Wire[], labels: NetLabel[]): Map<string, Point> {
  const bodies = new Map(parts.map(({ component, placement }) => [placement.ref, partBodyBox(component, placement)]))
  const fixed: Rect[] = [
    ...wires.map(wireBox),
    ...labels.map((label) => labelBox(label, labelDirection(label, parts, wires))),
  ]
  const places = new Map<string, Point>()
  const texts: Rect[] = []
  // Moved text is where it is; the others go around it.
  for (const { component, placement } of parts) {
    if (!placement.textOffset) continue
    const at = { x: placement.x + placement.textOffset.x, y: placement.y + placement.textOffset.y }
    places.set(placement.ref, at)
    texts.push(partTextBox(at, component))
  }
  for (const { component, placement } of parts) {
    if (placement.textOffset) continue
    const body = bodies.get(placement.ref)!
    const others = [...bodies].filter(([ref]) => ref !== placement.ref).map(([, box]) => box)
    const size = partTextBox({ x: 0, y: 0 }, component)
    const candidates = sidesInOrder(component, placement).map((side) => {
      const at = textStartBeside(body, side, size)
      const box = partTextBox(at, component)
      const covered = [...fixed, ...others, ...texts].filter((r) => overlaps(r, box)).length
      return { at, box, covered }
    })
    const best = candidates.reduce((a, b) => (b.covered < a.covered ? b : a))
    places.set(placement.ref, best.at)
    texts.push(best.box)
  }
  return places
}
