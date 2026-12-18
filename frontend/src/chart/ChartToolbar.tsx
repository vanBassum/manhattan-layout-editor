import { cn } from "cn"
import {
  Crosshair,
  Download,
  Eye,
  Grid2x2,
  Maximize,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import type { ReactNode } from "react"

import { canBeLogX } from "@/chart/sight"
import type { ChartData, ChartStyle } from "@/chart/types"
import { Toolbar, ToolbarButton, ToolbarDivider } from "@/components/Toolbar"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

interface Props {
  style: ChartStyle
  onStyleChange: (update: (style: ChartStyle) => ChartStyle) => void
  data: ChartData | null
  hasCursors: boolean
  onCursors: () => void
  onFit: () => void
  /** By a factor, above 1 to see more. */
  onZoom: (factor: number) => void
  /** Null when there is nothing to export. */
  exports: {
    png: () => void
    svg: () => void
    csv: (decimal: "." | ",") => void
    /** Whether a picture has the windows over the graph in it. */
    hasPanels: boolean
    onHasPanels: (hasPanels: boolean) => void
  } | null
  viewMenu?: ReactNode
  /** Before the others. */
  lead?: ReactNode
  /** Undo and redo, after the zoom. */
  history?: ReactNode
  /** Buttons for the windows over the graph, after Cursors. */
  tools?: ReactNode
}

export function ChartToolbar({
  style,
  onStyleChange,
  data,
  hasCursors,
  onCursors,
  onFit,
  onZoom,
  exports,
  viewMenu,
  lead,
  history,
  tools,
}: Props) {
  const change = (update: Partial<ChartStyle>) =>
    onStyleChange((current) => ({ ...current, ...update }))
  const scales =
    data?.scales.filter(({ isLinear }) => !isLinear).map(({ id }) => id) ?? []
  const isLogY =
    scales.length > 0 && scales.every((id) => style.logScales.includes(id))
  return (
    <Toolbar
      label="Graph"
      lead={lead}
      end={
        <>
          <ToolbarButton
            name="Grid"
            isPressed={style.hasGrid}
            onClick={() => change({ hasGrid: !style.hasGrid })}
          >
            <Grid2x2 />
          </ToolbarButton>
          <Popover>
            <PopoverTrigger
              render={<ToolbarButton name="View">{<Eye />}</ToolbarButton>}
            />
            <PopoverContent align="end" className="w-60 gap-1">
              {!data?.raster && (
                <>
                  {/* Decibels and degrees are never logarithmic, so then it has no use. */}
                  {scales.length > 0 && (
                    <Check
                      text="Logarithmic y-axis"
                      isOn={isLogY}
                      isPossible
                      onToggle={() =>
                        onStyleChange((current) => ({
                          ...current,
                          logScales: [
                            ...current.logScales.filter(
                              (id) => !scales.includes(id)
                            ),
                            ...(isLogY ? [] : scales),
                          ],
                        }))
                      }
                    />
                  )}
                  <Check
                    text="Logarithmic x-axis"
                    isOn={style.isLogX}
                    isPossible={data !== null && canBeLogX(data)}
                    onToggle={() => change({ isLogX: !style.isLogX })}
                  />
                </>
              )}
              <Check
                text="A dot on every point"
                isOn={style.hasPoints}
                isPossible
                onToggle={() => change({ hasPoints: !style.hasPoints })}
              />
              {!data?.raster && (
                <p className="pb-1 text-muted-foreground">
                  Right-click an axis to set its range.
                </p>
              )}
              {viewMenu}
            </PopoverContent>
          </Popover>
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={!exports}
              render={
                <ToolbarButton name="Export">{<Download />}</ToolbarButton>
              }
            />
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onClick={exports?.png}>
                Picture (PNG)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={exports?.svg}>
                Picture (SVG)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exports?.csv(".")}>
                Values (CSV)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exports?.csv(",")}>
                Values (CSV with decimal comma)
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuCheckboxItem
                checked={exports?.hasPanels ?? false}
                onCheckedChange={(checked) => exports?.onHasPanels(checked)}
              >
                Include panels
              </DropdownMenuCheckboxItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      }
    >
      <ToolbarButton name="Fit" onClick={onFit}>
        <Maximize />
      </ToolbarButton>
      <ToolbarButton name="Zoom out" onClick={() => onZoom(1.4)}>
        <ZoomOut />
      </ToolbarButton>
      <ToolbarButton name="Zoom in" onClick={() => onZoom(1 / 1.4)}>
        <ZoomIn />
      </ToolbarButton>
      {history && (
        <>
          <ToolbarDivider />
          {history}
        </>
      )}
      <ToolbarDivider />
      <ToolbarButton
        name="Cursors"
        isPressed={hasCursors}
        disabled={!data}
        onClick={onCursors}
      >
        <Crosshair />
      </ToolbarButton>
      {tools}
    </Toolbar>
  )
}

function Check({
  text,
  isOn,
  isPossible,
  onToggle,
}: {
  text: string
  isOn: boolean
  isPossible: boolean
  onToggle: () => void
}) {
  return (
    <label
      className={cn(
        "flex min-h-7 items-center gap-2",
        isPossible ? "cursor-pointer" : "text-muted-foreground"
      )}
    >
      <input
        type="checkbox"
        checked={isOn}
        disabled={!isPossible}
        onChange={onToggle}
        className="size-4 accent-primary"
      />
      {text}
    </label>
  )
}
