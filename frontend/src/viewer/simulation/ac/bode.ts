import type { MiniCurves } from "@/chart/MiniChart"
import type { Schemas } from "@/api/client"
import type { DesignPart, WireStretch } from "@/viewer/design"
import { readingOfPart } from "@/viewer/simulation/sweep/miniCurves"

type Shape = Schemas["AcShape"]

/** The signal in a part over all frequencies. */
export function bodesOfPart(shapes: Shape[], { reference }: DesignPart) {
  const names = shapes.map(({ name }) => name)
  return bodesOf(shapes, [readingOfPart(names, reference)])
}

/** The voltage on a stretch of wire over all frequencies, and its current when a reading is the same current. */
export const bodesOfWire = (
  shapes: Shape[],
  { net, currentReading }: WireStretch
) => bodesOf(shapes, [net, currentReading])

/** Where there is no signal at all, there is no shape to see. */
const bodesOf = (
  shapes: Shape[],
  names: (string | null | undefined)[]
): MiniCurves[] =>
  names.flatMap((name) =>
    shapes
      .filter(
        (shape) =>
          shape.name === name && shape.amplitude.some((value) => value !== null)
      )
      .map(({ name, unit, hertz, amplitude, phase, point }) => ({
        name,
        unit,
        x: { name: "Frequency", unit: "Hz", values: hertz },
        curves: [amplitude],
        phase,
        point: { curve: 0, index: point },
      }))
  )
