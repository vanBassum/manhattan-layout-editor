import type { Schemas } from "@/api/client"

type Ink = NonNullable<Schemas["Ink"]>

/** The colour of everything that can be drawn. The light ones are those of the screenshots. */
const colors: Record<Ink, string> = {
  background: "var(--canvas)",
  grid: "light-dark(#e3e7eb, #262b31)",
  ruler: "light-dark(#f3f5f7, #1c1f24)",
  rulerText: "light-dark(#55606b, #8a939d)",
  text: "light-dark(#1f2328, #e3e6ea)",
  mutedText: "light-dark(#4c5a67, #9aa3ad)",
  symbol: "light-dark(#22272d, #d5d9de)",
  symbolBody: "light-dark(#8a9ee6, #4f63b8)",
  wire: "light-dark(#000000, #e6e6e6)",
  netName: "light-dark(#1d4fb8, #8fb0ff)",
  copper: "light-dark(#d9945a, #a9693a)",
  planeCopper: "light-dark(#ecc9a4, #5c3d25)",
  copperText: "light-dark(#5a2c00, #ffe6cf)",
  lead: "light-dark(#777777, #b4b9bf)",
  lightBody: "light-dark(#9a7444e6, #b08a58e6)",
  darkBody: "light-dark(#333333e6, #2b2e33e6)",
  blueBody: "light-dark(#3c6ea8e6, #35649ae6)",
  metal: "light-dark(#c4c8cc, #9aa0a6)",
  // White stands out on a body. Without bodies around it, the text is as dark as any other.
  bodyText: "var(--body-text, #ffffff)",
  good: "light-dark(#2b8a3e, #37a34d)",
  problem: "light-dark(#e02020, #ff5c5c)",
  unused: "light-dark(#8b96a3, #7b8794)",
  voltage: "light-dark(#15803d, #4ade80)",
  current: "light-dark(#cf5c00, #fb923c)",
  power: "light-dark(#a21caf, #e879f9)",
  warning: "var(--warning)",
  // The hues of palette.ts, for a graph that the backend draws.
  series1: "light-dark(#257de0, #338ced)",
  series2: "light-dark(#f47230, #e76624)",
  series3: "light-dark(#00b894, #00a888)",
  series4: "light-dark(#f2a600, #d28e05)",
  series5: "light-dark(#ee7fac, #e24d8b)",
  series6: "light-dark(#008a17, #0aac23)",
  series7: "light-dark(#6a4ce2, #9887ef)",
  series8: "light-dark(#ec4647, #eb6263)",
}

export const colorOf = (ink: Schemas["Ink"]) => (ink ? colors[ink] : "none")
