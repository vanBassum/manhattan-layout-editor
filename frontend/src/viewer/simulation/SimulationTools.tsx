import { cn } from "cn"

import { colorOf } from "@/viewer/canvas/inks"
import { useLayers, viewOfLayer } from "@/viewer/layers"
import { ToolButton } from "@/viewer/ToolButton"

const readings = [
  ["V", "voltages", "Voltage", "voltage"],
  ["I", "currents", "Current", "current"],
  ["P", "powers", "Power", "power"],
] as const

/** Which readings are in the drawing. */
export function SimulationTools() {
  const [views, changeLayer] = useLayers("simulation")
  return (
    <>
      <div className="mx-1 h-9 w-px shrink-0 bg-border" />
      {readings.map(([letter, layer, name, ink]) => {
        const { isVisible } = viewOfLayer(views, layer)
        return (
          <ToolButton
            key={layer}
            name={name}
            aria-pressed={isVisible}
            onClick={() => changeLayer(layer, { isVisible: !isVisible })}
            className={cn(!isVisible && "text-muted-foreground")}
          >
            <span
              aria-hidden
              className="text-base leading-[18px] font-bold"
              style={isVisible ? { color: colorOf(ink) } : undefined}
            >
              {letter}
            </span>
          </ToolButton>
        )
      })}
    </>
  )
}
