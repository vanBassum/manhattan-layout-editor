import { seriesOf } from "@/components/series"
import { useStored } from "@/settings/useStored"

/** How finely the wheel goes through the numbers: along which series. */
export const scrollResolutions = [
  { id: "coarse", name: "Coarse", series: seriesOf("oneTwoFive") },
  { id: "normal", name: "Normal", series: seriesOf("e6") },
  { id: "fine", name: "Fine", series: seriesOf("e12") },
  { id: "extraFine", name: "Extra fine", series: seriesOf("e24") },
] as const

export type ScrollResolution = (typeof scrollResolutions)[number]["id"]

/** For every number field alike; this browser remembers it. */
export const useScrollResolution = () =>
  useStored<ScrollResolution>("scrollResolution", "coarse")

export const stopsOf = (resolution: ScrollResolution): readonly number[] =>
  scrollResolutions.find(({ id }) => id === resolution)!.series.stops
