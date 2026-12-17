import type { ChartPlaces } from "@/chart/Chart"
import type { SpectrumStretch } from "@/viewer/simulation/transient/spectrum/spectrum"

/** Which part of the time the spectrum is of, in the graph. */
export function WindowBand({
  places: { box, plot, leftOf },
  stretch,
}: {
  places: ChartPlaces
  stretch: SpectrumStretch
}) {
  const left = Math.max(box.left, leftOf(stretch.from))
  const right = Math.min(box.left + plot.width, leftOf(stretch.to))
  return (
    right > left && (
      <div
        className="pointer-events-none absolute border-x border-primary/40 bg-primary/5"
        style={{ left, top: box.top, width: right - left, height: plot.height }}
      />
    )
  )
}
