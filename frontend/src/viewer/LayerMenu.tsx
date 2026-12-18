import { cn } from "cn"
import { Eye, EyeOff } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import type { DrawingName } from "@/viewer/design"
import { layersOf, useLayers, viewOfLayer } from "@/viewer/layers"
import { ToolbarButton } from "@/components/Toolbar"

/** Shows, hides and fades the layers of the drawing. */
export function LayerMenu({ name }: { name: DrawingName }) {
  const [views, changeLayer] = useLayers(name)
  return (
    <Popover>
      <PopoverTrigger
        render={<ToolbarButton name="View">{<Eye />}</ToolbarButton>}
      />
      <PopoverContent align="end" className="w-72 gap-1">
        {layersOf[name].map(([layer, label]) => {
          const { isVisible, opacity } = viewOfLayer(views, layer)
          return (
            <div key={layer} className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                aria-label={label}
                aria-pressed={isVisible}
                className={cn(
                  isVisible ? "text-primary" : "text-muted-foreground"
                )}
                onClick={() => changeLayer(layer, { isVisible: !isVisible })}
              >
                {isVisible ? <Eye /> : <EyeOff />}
              </Button>
              <span
                className={cn("flex-1", !isVisible && "text-muted-foreground")}
              >
                {label}
              </span>
              <input
                type="range"
                aria-label={`Opacity of ${label}`}
                min={0.1}
                max={1}
                step={0.05}
                value={opacity}
                disabled={!isVisible}
                onChange={(event) =>
                  changeLayer(layer, { opacity: event.target.valueAsNumber })
                }
                className="w-24 accent-primary disabled:opacity-40"
              />
            </div>
          )
        })}
      </PopoverContent>
    </Popover>
  )
}
