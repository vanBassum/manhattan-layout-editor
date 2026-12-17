/** What can be calculated, in the order of the menu. A sweep is none of these: it repeats one. */
export const analyses = {
  "operating-point": "DC operating point",
  ac: "Frequency response (AC)",
  transient: "Transient",
}

export type Analysis = keyof typeof analyses

/** The ways to look at what an analysis gave. */
export type ResultView = "schematic" | "graph" | "spectrum"
