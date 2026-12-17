import { expect, test } from "vitest"

import {
  endsOf,
  moved,
  roomOf,
  settingsOf,
  windowOf,
} from "@/viewer/simulation/transient/spectrum/window"

const stretch = {
  earliest: 0,
  from: 0.01,
  to: 0.03,
  periods: 20,
  tones: [1000],
  upTo: 10_000,
  window: "hann" as const,
  spacing: 50,
}
const room = roomOf(stretch, 0.03)!
const window = windowOf(stretch, room)

test("a window moves by whole periods, and only what is moved changes", () => {
  expect(window).toEqual({ periods: 20, before: 0 })
  expect(moved(window, "from", 5, room)).toEqual({ periods: 15, before: 0 })
  expect(moved(window, "to", -5, room)).toEqual({ periods: 15, before: 5 })
  expect(moved(window, "both", -5, room)).toEqual({ periods: 20, before: 5 })
})

test("it stays in the measurement, and has at least four periods", () => {
  expect(moved(window, "from", -50, room)).toEqual({ periods: 30, before: 0 })
  expect(moved(window, "from", 50, room)).toEqual({ periods: 4, before: 0 })
  expect(moved(window, "to", 50, room)).toEqual(window)
  expect(moved(window, "to", -50, room)).toEqual({ periods: 4, before: 16 })
  expect(moved(window, "both", -50, room)).toEqual({ periods: 20, before: 10 })
})

test("its end is only in the design when it is not that of the measurement", () => {
  expect(settingsOf(window, room)).toEqual({ periods: 20, endsAt: null })
  const earlier = moved(window, "to", -2, room)
  expect(settingsOf(earlier, room)).toEqual({ periods: 18, endsAt: 0.028 })
  expect(endsOf(earlier, room)[0]).toBeCloseTo(0.01, 12)
})

test("without a signal that repeats there is nothing to choose", () => {
  expect(roomOf({ ...stretch, periods: null }, 0.03)).toBeNull()
})
