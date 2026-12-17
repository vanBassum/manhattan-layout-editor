import type { ChartCurve } from "@/chart/types"

/** In pixels: more than the curve itself, so that its colour stays what it is. */
export const haloWidth = 9

/** What is behind the curves where they are too high for something: one for each curve with such a place. */
export const halosOf = (curves: ChartCurve[], isDark: boolean): ChartCurve[] =>
  curves.flatMap(({ warned, ...curve }) =>
    warned?.length
      ? [
          {
            ...curve,
            color: isDark ? "#6b5312" : "#ffdc7a",
            values: curve.values.map((value, k) =>
              warned.some(([from, to]) => from <= k && k <= to) ? value : null
            ),
          },
        ]
      : []
  )
