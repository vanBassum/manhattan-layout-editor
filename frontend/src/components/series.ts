/** The series of round numbers that values go along: the same stops from 1 up to 10 in every decade. */
export const series = [
  { id: "oneTwoFive", name: "1–2–5", stops: [1, 2, 5] },
  { id: "e6", name: "E6", stops: [1, 1.5, 2.2, 3.3, 4.7, 6.8] },
  {
    id: "e12",
    name: "E12",
    stops: [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2],
  },
  {
    id: "e24",
    name: "E24",
    stops: [
      1, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2, 2.2, 2.4, 2.7, 3, 3.3, 3.6, 3.9, 4.3,
      4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1,
    ],
  },
] as const

export type SeriesId = (typeof series)[number]["id"]

export const seriesOf = (id: SeriesId) =>
  series.find((other) => other.id === id)!
