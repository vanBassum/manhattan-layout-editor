import type { DesignPart, WireStretch } from "@/viewer/design"

/** What a card is about. A wire is known by its place in the list, and by its net to see whether it still is that one. */
export type CardSubject =
  | { kind: "part"; part: string }
  | { kind: "wire"; wire: number; net: string | null }

/** A card that stays open, like a probe that was put somewhere. */
export interface OpenCard {
  subject: CardSubject
  /** Its corner [x, y] in the drawing, so that it goes along when that moves. */
  at: [number, number]
  /** What it points at, in the drawing. */
  from: [number, number]
}

export type ChangeCards = (update: (cards: OpenCard[]) => OpenCard[]) => void

export const keyOf = (subject: CardSubject) =>
  subject.kind === "part" ? `part ${subject.part}` : `wire ${subject.wire}`

export const isAbout = (card: OpenCard, subject: CardSubject) =>
  keyOf(card.subject) === keyOf(subject)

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
