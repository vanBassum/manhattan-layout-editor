import { useStored } from "@/settings/useStored"

/** How finely the wheel goes through the numbers: the values that it stops at from 1 to 10, and so on per decade. */
export const scrollResolutions = [
  { id: "coarse", name: "Coarse", hint: "1–2–5", stops: [1, 2, 5] },
  {
    id: "normal",
    name: "Normal",
    hint: "E6",
    stops: [1, 1.5, 2.2, 3.3, 4.7, 6.8],
  },
  {
    id: "fine",
    name: "Fine",
    hint: "E12",
    stops: [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2],
  },
  {
    id: "extraFine",
    name: "Extra fine",
    hint: "E24",
    stops: [
      1, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2, 2.2, 2.4, 2.7, 3, 3.3, 3.6, 3.9, 4.3,
      4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1,
    ],
  },
] as const

export type ScrollResolution = (typeof scrollResolutions)[number]["id"]

/** For every number field alike; this browser remembers it. */
export const useScrollResolution = () =>
  useStored<ScrollResolution>("scrollResolution", "coarse")

export const stopsOf = (resolution: ScrollResolution): readonly number[] =>
  scrollResolutions.find(({ id }) => id === resolution)!.stops
