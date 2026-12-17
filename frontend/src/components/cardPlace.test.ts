import { expect, test } from "vitest"

import { freePlace } from "@/components/cardPlace"

const card = { width: 200, height: 300 }
const space = { width: 1000, height: 700 }

test("a card goes where it is wanted, or else to the closest place where it covers no other one", () => {
  const wanted = { left: 400, top: 200 }
  expect(freePlace(wanted, card, space, [])).toBe(wanted)

  const other = { left: 450, top: 250 }
  const place = freePlace(wanted, card, space, [other])

  expect(Math.abs(place.left - other.left)).toBeGreaterThanOrEqual(200)
  expect(place).toEqual({ left: 240, top: 200 })
})

test("without a free place it covers another one rather than leaving the drawing", () => {
  const small = { width: 250, height: 320 }
  const wanted = { left: 20, top: 10 }

  expect(freePlace(wanted, card, small, [{ left: 30, top: 10 }])).toBe(wanted)
})
