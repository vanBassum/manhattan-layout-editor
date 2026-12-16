import { useStored } from "@/settings/useStored"
import type { DrawingName } from "@/viewer/design"

// A part in a schematic is a few steps of the grid; on a board every 5 mm reads easily.
const defaults: Record<DrawingName, number> = {
  schematic: 6,
  simulation: 6,
  board: 5,
}

/** Every how many lines of the grid one is solid. */
export const useGridLines = (name: DrawingName) =>
  useStored(`grid-lines.${name}`, defaults[name])
