import { render } from "@testing-library/react"
import { expect, test, vi } from "vitest"

import { CurveCanvas } from "@/chart/CurveCanvas"
import type { ChartCurve } from "@/chart/types"

/** A curve along values of its own that go back, as a reading along a sweep can. */
const curve: ChartCurve = {
  id: "β 0",
  scale: "auto",
  color: "red",
  unit: "",
  x: [1, 3, 2],
  values: [100, 110, 120],
  column: "β",
  columnColor: "red",
  row: null,
}

test("a curve is drawn where its values are, in their order, also when they go back along x", () => {
  const lineTo = vi.spyOn(Path2D.prototype, "lineTo")
  render(
    <CurveCanvas
      x={{ label: "VCE", unit: "V", values: [1, 2, 3] }}
      scales={[{ id: "auto", label: "β", unit: "" }]}
      curves={[curve]}
      sight={{
        x: { range: [0, 4], isLog: false },
        y: { auto: { range: [0, 200], isLog: false } },
      }}
      width={800}
      height={400}
      box={{ left: 68, right: 20, top: 10, bottom: 40 }}
      raster={undefined}
      hasGrid
      hasPoints={false}
      isDark={false}
      lit={null}
      taken={[]}
    />
  )

  // The line through the three values; after it uPlot closes what it would fill.
  const lefts = lineTo.mock.calls.slice(0, 3).map(([left]) => left)
  expect(lefts.every(Number.isFinite)).toBe(true)
  // Out to 3, and back to 2.
  expect(lefts[1]).toBeGreaterThan(lefts[0])
  expect(lefts[2]).toBeLessThan(lefts[1])
})
