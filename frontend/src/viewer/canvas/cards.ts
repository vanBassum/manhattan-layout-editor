import type { Design, DesignPart, WireStretch } from "@/viewer/design"

/**
 * What a card is about. A wire is known by its place in the list of one measurement. In another one it can be elsewhere in
 * that list, so a card that stays open finds it again with {@link onWires}.
 */
export type CardSubject =
  | { kind: "part"; part: string }
  | { kind: "wire"; wire: number; net: string | null }

/** A card that stays open, like a probe that was put somewhere. */
export interface OpenCard {
  subject: CardSubject
  /** Its corner [x, y] in the drawing, so that it goes along when that moves. */
  at: [number, number]
  /** What it points at, in the drawing. For a wire that is a point on it. */
  from: [number, number]
}

export type ChangeCards = (update: (cards: OpenCard[]) => OpenCard[]) => void

export const keyOf = (subject: CardSubject) =>
  subject.kind === "part" ? `part ${subject.part}` : `wire ${subject.wire}`

export const isAbout = (card: OpenCard, subject: CardSubject) =>
  keyOf(card.subject) === keyOf(subject)

type Point = [number, number]
type DrawingItem = Design["drawing"]["items"][number]

/** The cards with the places that their wires have in this drawing. A wire that is not there any more has none: -1. */
export const onWires = (cards: OpenCard[], items: DrawingItem[]): OpenCard[] =>
  cards.map((card) => {
    const { subject, from } = card
    if (subject.kind === "part") {
      return card
    }
    const wire = items.find(
      (item) =>
        item.type === "path" &&
        item.stretch !== null &&
        item.net === subject.net &&
        distance(nearestOn(item.lines, from), from) < 1e-3
    )
    return { ...card, subject: { ...subject, wire: wire?.stretch ?? -1 } }
  })

/** The point of a stretch of wire that is the closest to another point. */
export const pointOnWire = (
  wire: number,
  items: DrawingItem[],
  point: Point
): Point =>
  nearestOn(
    items.flatMap((item) =>
      item.type === "path" && item.stretch === wire ? item.lines : []
    ),
    point
  )

function nearestOn(lines: number[][][], point: Point): Point {
  const points = lines.flatMap((line) =>
    line.slice(1).map((end, k) => nearestOnLine(line[k], end, point))
  )
  return points.reduce(
    (best, other) =>
      distance(other, point) < distance(best, point) ? other : best,
    points[0] ?? point
  )
}

function nearestOnLine([x, y]: number[], end: number[], point: Point): Point {
  const [dx, dy] = [end[0] - x, end[1] - y]
  const along =
    ((point[0] - x) * dx + (point[1] - y) * dy) / (dx * dx + dy * dy || 1)
  const part = Math.min(1, Math.max(0, along))
  return [x + part * dx, y + part * dy]
}

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** What a card says it is about. Null when that is not in the design any more. */
export function titleOf(
  subject: CardSubject,
  parts: DesignPart[],
  wires: WireStretch[]
): { title: string; subtitle?: string } | null {
  if (subject.kind === "part") {
    const part = parts.find(({ reference }) => reference === subject.part)
    return part ? { title: part.reference, subtitle: part.component } : null
  }
  const wire = wires[subject.wire]
  return wire?.net === subject.net ? { title: wire.net ?? "Wire" } : null
}
