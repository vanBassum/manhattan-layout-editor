import type { Schemas } from "@/api/client"
import { useStored } from "@/settings/useStored"
import type { DrawingName } from "@/viewer/design"

/** What can be shown or hidden. The backend says what is on which layer; the grid is drawn here. */
export type LayerName = NonNullable<Schemas["Layer"]> | "grid"

export interface LayerView {
  isVisible: boolean
  /** From 0 to 1. */
  opacity: number
}

export type LayerViews = Partial<Record<LayerName, LayerView>>

/** The layers of each side, in the order of the menu. */
export const layersOf: Record<DrawingName, [LayerName, string][]> = {
  schematic: [
    ["references", "References"],
    ["values", "Values"],
    ["pinNames", "Pin names"],
    ["netNames", "Net names"],
    ["grid", "Grid"],
  ],
  simulation: [
    ["voltages", "Voltages"],
    ["currents", "Currents"],
    ["powers", "Powers"],
    ["limits", "Exceeded limits"],
    ["references", "References"],
    ["values", "Values"],
    ["pinNames", "Pin names"],
    ["netNames", "Net names"],
    ["grid", "Grid"],
  ],
  board: [
    ["copper", "Copper islands"],
    ["components", "Components"],
    ["leads", "Leads"],
    ["references", "References"],
    ["values", "Values"],
    ["netNames", "Net names"],
    ["grid", "Grid"],
  ],
}

const shown: LayerView = { isVisible: true, opacity: 1 }

const hidden: LayerView = { isVisible: false, opacity: 1 }

// The wires already say what is connected; the copper is easier to read with its name in it.
export const defaultLayers: Record<DrawingName, LayerViews> = {
  schematic: { netNames: hidden },
  // Enough to see how it is set, with room left to read it.
  simulation: { netNames: hidden, pinNames: hidden, powers: hidden },
  board: {},
}

export const viewOfLayer = (views: LayerViews, name: LayerName | null) =>
  (name && views[name]) ?? shown

/** What is fainter than this is there to look through, so a click goes to what is behind it. */
const faint = 0.5

export const isSolid = ({ isVisible, opacity }: LayerView) =>
  isVisible && opacity >= faint

/** How the layers of a side look, the same for every project. */
export function useLayers(name: DrawingName) {
  const [views, change] = useStored(`layers.${name}`, defaultLayers[name])
  const changeLayer = (name: LayerName, update: Partial<LayerView>) =>
    change((current) => ({
      ...current,
      [name]: { ...viewOfLayer(current, name), ...update },
    }))
  return [views, changeLayer] as const
}
