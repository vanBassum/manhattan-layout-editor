import { expect, test } from "vitest"

import type { AcChannel, AcResult } from "@/viewer/simulation/ac/ac"
import { notesOf } from "@/viewer/simulation/ac/acCurves"

const gain: AcChannel = { reading: "OUT", reference: "IN", quantity: "gain" }

/** A result with these warnings for each trace, over C1 from 1.1 µF in steps of as much. */
function resultWith(
  warnings: string[][],
  failed: AcResult["failed"] = []
): AcResult {
  return {
    traces: {
      name: "C1",
      unit: "F",
      values: warnings.map((_, k) => (k + 1) * 1.1e-6),
    },
    failed,
    responses: [
      {
        reading: "OUT",
        reference: "IN",
        traces: warnings.map((texts) => ({ warnings: texts })),
      },
    ],
  } as unknown as AcResult
}

const notes = (warnings: string[][], failed?: AcResult["failed"]) =>
  notesOf(resultWith(warnings, failed), [gain])

const turns = (degrees: number) =>
  `The phase turns ${degrees}° between 158 kHz and 162 kHz.`

test("what is the same for all traces is told once", () => {
  expect(notes([[turns(95)], [turns(95)], [turns(95)]])).toEqual([
    { text: turns(95), traces: "All 3 traces", isFailure: false, alike: [] },
  ])
})

test("traces in a row are named by the first and the last of them", () => {
  const warned = [turns(95)]
  expect(
    notes([warned, [], warned, warned, warned, [], warned, warned])[0].traces
  ).toBe("1.1 µF, 3.3 µF to 5.5 µF, 7.7 µF, 8.8 µF")
})

test("what differs only in its numbers is one note, with nothing left out", () => {
  expect(notes([[turns(95)], [turns(120)], [turns(120)]])).toEqual([
    {
      text: turns(120),
      traces: "2.2 µF, 3.3 µF",
      isFailure: false,
      alike: [{ text: turns(95), traces: "1.1 µF" }],
    },
  ])
})

test("a trace that failed stays apart from a warning", () => {
  const all = notes(
    [[], [turns(95)]],
    [{ trace: 0, reason: "It does not add up." }]
  )
  expect(all.map(({ isFailure, traces }) => [isFailure, traces])).toEqual([
    [true, "1.1 µF"],
    [false, "2.2 µF"],
  ])
})
