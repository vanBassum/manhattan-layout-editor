import { expect, test } from "vitest"

import { onWires, pointOnWire, type OpenCard } from "@/viewer/canvas/cards"
import type { Design } from "@/viewer/design"

const wire = (
  stretch: number,
  net: string,
  ...line: number[][]
): Design["drawing"]["items"][number] => ({
  type: "path",
  lines: [line],
  closed: false,
  fill: null,
  stroke: "wire",
  strokeWidth: 0.1,
  part: null,
  net,
  stretch,
  layer: null,
})

const wiresOf = (cards: OpenCard[]) =>
  cards.map(({ subject }) => (subject.kind === "wire" ? subject.wire : null))

test("a card on a wire stays with that wire when others come before it in the list", () => {
  const before = [wire(0, "GND", [0, 0], [10, 0])]
  const from = pointOnWire(0, before, [4, 0.3])
  expect(from).toEqual([4, 0])
  const cards: OpenCard[] = [
    { subject: { kind: "wire", wire: 0, net: "GND" }, at: [0, 5], from },
    { subject: { kind: "part", part: "R1" }, at: [0, 9], from: [4, 0] },
  ]

  const after = [
    wire(0, "GND", [0, 8], [10, 8]),
    wire(1, "GND", [0, 0], [10, 0]),
  ]
  expect(wiresOf(onWires(cards, after))).toEqual([1, null])

  // It is gone, or it is another net now.
  expect(wiresOf(onWires(cards, after.slice(0, 1)))).toEqual([-1, null])
  expect(wiresOf(onWires(cards, [wire(0, "OUT", [0, 0], [10, 0])]))).toEqual([
    -1,
    null,
  ])
})
