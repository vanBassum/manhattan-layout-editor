import { useStored } from "@/settings/useStored"
import type { Side } from "@/viewer/design"

// A part in a schematic is a few steps of the grid; on a board every 5 mm reads easily.
const defaults: Record<Side, number> = { schematic: 6, board: 5 }

/** Every how many lines of the grid one is solid. */
export const useGridLines = (side: Side) =>
  useStored(`grid-lines.${side}`, defaults[side])
