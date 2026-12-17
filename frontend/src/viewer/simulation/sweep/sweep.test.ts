import { expect, test } from "vitest"

import {
  stepBeforeSwap,
  swapped,
  type SwappedAxis,
  type SweepData,
} from "@/viewer/simulation/sweep/sweep"

const sweep: SweepData = {
  x: { kind: "trimmer", subject: "RV1", from: 30, to: 90, step: 0.5 },
  traces: { kind: "temperature", from: 0, to: 75, step: 25 },
  channels: [{ reading: "Ic(Q2)", isAbsolute: true }],
}

const none: SwappedAxis[] = []

test("after a swap there are enough points for a curve, and few enough traces", () => {
  const once = swapped(sweep, none)

  expect(once.sweep.x).toEqual({ ...sweep.traces, step: 2 })
  expect(once.sweep.traces).toEqual({ ...sweep.x, step: 5 })
  expect(once.sweep.channels).toBe(sweep.channels)
  expect(stepBeforeSwap(once.sweep.x, once.memory)).toBe(25)
  expect(stepBeforeSwap(once.sweep.traces, once.memory)).toBe(0.5)
})

test("swapping twice gives back exactly what there was, and so does every next pair", () => {
  let state = { sweep, memory: none }
  for (let pair = 0; pair < 3; pair++) {
    state = swapped(state.sweep, state.memory)
    expect(stepBeforeSwap(state.sweep.x, state.memory)).toBe(25)
    expect(stepBeforeSwap(state.sweep.traces, state.memory)).toBe(0.5)
    state = swapped(state.sweep, state.memory)
    expect(state.sweep).toEqual(sweep)
    // It is as it was, so there is nothing to tell.
    expect(stepBeforeSwap(state.sweep.x, state.memory)).toBeNull()
    expect(stepBeforeSwap(state.sweep.traces, state.memory)).toBeNull()
  }
})

test("what somebody set after the swap is not overwritten by what was before", () => {
  const { sweep: once, memory } = swapped(sweep, none)
  const own = { ...once, traces: { ...once.traces!, step: 10 } }

  const twice = swapped(own, memory)

  expect(twice.sweep.x.step).not.toBe(0.5)
  expect(twice.sweep.traces).toEqual(sweep.traces)
})

test("steps that are of use in both places stay", () => {
  const both: SweepData = {
    ...sweep,
    x: { ...sweep.x, step: 5 },
    traces: { ...sweep.traces!, step: 3 },
  }

  const { sweep: once, memory } = swapped(both, none)

  expect(once).toEqual({ ...both, x: both.traces, traces: both.x })
  expect(stepBeforeSwap(once.x, memory)).toBeNull()
  expect(stepBeforeSwap(once.traces, memory)).toBeNull()
})

test("a step that only fits in one place comes back too", () => {
  const few: SweepData = { ...sweep, x: { ...sweep.x, step: 6 } }

  const once = swapped(few, none)
  expect(once.sweep.traces).toEqual(few.x)
  const twice = swapped(once.sweep, once.memory)

  expect(twice.sweep).toEqual(few)
})
