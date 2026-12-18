import { Eye } from "lucide-react"

import { ToolbarButton } from "@/components/Toolbar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { MenuCheck, MenuSection } from "@/components/ViewMenu"
import type { DrawingName } from "@/viewer/design"
import { layersOf, useLayers, viewOfLayer } from "@/viewer/layers"

/** Shows, hides and fades the layers of the drawing. */
export function LayerMenu({ name }: { name: DrawingName }) {
  const [views, changeLayer] = useLayers(name)
  return (
    <Popover>
      <PopoverTrigger
        render={<ToolbarButton name="View">{<Eye />}</ToolbarButton>}
      />
      <PopoverContent align="end" className="w-72 gap-0">
        <MenuSection title="Layers">
          {layersOf[name].map(([layer, label]) => {
            const { isVisible, opacity } = viewOfLayer(views, layer)
            return (
              <MenuCheck
                key={layer}
                text={label}
                isOn={isVisible}
                onToggle={() => changeLayer(layer, { isVisible: !isVisible })}
                end={
                  <input
                    type="range"
                    aria-label={`Opacity of ${label}`}
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={opacity}
                    disabled={!isVisible}
                    onChange={(event) =>
                      changeLayer(layer, {
                        opacity: event.target.valueAsNumber,
                      })
                    }
                    className="w-24 accent-primary disabled:opacity-40"
                  />
                }
              />
            )
          })}
        </MenuSection>
      </PopoverContent>
    </Popover>
  )
}
