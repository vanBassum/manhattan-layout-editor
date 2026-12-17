import { isUsable, type Range } from "@/chart/range"
import { canBeLogX, type Sight } from "@/chart/sight"
import type { ChartData, ChartStyle, ChartView } from "@/chart/types"
import type { ScreenPoint } from "@/components/cardPlace"
import { parseQuantity, exactQuantity } from "@/components/quantity"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTitle } from "@/components/ui/popover"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ValueField } from "@/components/ValueField"

/** In place of the id of a scale. */
export const xAxis = "x"

interface Props {
  /** On the screen. */
  at: ScreenPoint
  /** The id of a scale, or that of x. */
  axis: string
  data: ChartData
  sight: Sight
  onViewChange: (update: (view: ChartView) => ChartView) => void
  onStyleChange: (update: (style: ChartStyle) => ChartStyle) => void
  onClose: () => void
}

/** The range of one axis, and how it is spread. */
export function AxisMenu({
  at,
  axis,
  data,
  sight,
  onViewChange,
  onStyleChange,
  onClose,
}: Props) {
  const isX = axis === xAxis
  const about = isX ? data.x : data.scales.find(({ id }) => id === axis)
  const shown = isX ? sight.x : sight.y[axis]
  if (!about || !shown) {
    return null
  }
  const { label, unit } = about
  const { range, isLog } = shown
  const whyNotLog = isX
    ? canBeLogX(data)
      ? null
      : "It starts at 0 or below, and that has no place on a logarithmic axis."
    : data.scales.find(({ id }) => id === axis)?.isLinear
      ? "Its values are logarithmic already, or go through 0."
      : null

  const setRange = (next: Range | undefined) =>
    onViewChange((view) =>
      isX ? { ...view, x: next } : { ...view, y: withRange(view.y, axis, next) }
    )
  const setIsLog = (next: boolean) => {
    onStyleChange((style) =>
      isX
        ? { ...style, isLogX: next }
        : {
            ...style,
            logScales: [
              ...style.logScales.filter((id) => id !== axis),
              ...(next ? [axis] : []),
            ],
          }
    )
    // What was in sight on the other kind of axis can be nearly nothing on this one.
    setRange(undefined)
  }
  const field = (name: "From" | "To") => {
    const end = name === "From" ? 0 : 1
    const rangeWith = (text: string): Range | null => {
      const value = parseQuantity(text, unit)
      const next: Range = [...range]
      if (value === null) {
        return null
      }
      next[end] = value
      return isUsable(next, isLog) ? next : null
    }
    return (
      <div className="flex items-center gap-2">
        <span className="w-10 text-muted-foreground">{name}</span>
        <div className="flex-1">
          <ValueField
            label={`${label} ${name.toLowerCase()}`}
            value={exactQuantity(range[end], unit)}
            isUnsaved={false}
            accepts={(text) => rangeWith(text) !== null}
            onSet={(text) => setRange(rangeWith(text) ?? undefined)}
          />
        </div>
      </div>
    )
  }

  return (
    <Popover open onOpenChange={(open) => !open && onClose()}>
      <PopoverContent
        align="start"
        anchor={{ getBoundingClientRect: () => new DOMRect(at.x, at.y, 0, 0) }}
        className="w-56 gap-2"
      >
        <PopoverTitle>{label}</PopoverTitle>
        <ToggleGroup
          aria-label="How it is spread"
          variant="outline"
          className="w-full"
          value={[isLog ? "log" : "linear"]}
          onValueChange={([next]) => next && setIsLog(next === "log")}
        >
          <ToggleGroupItem value="linear" className="flex-1">
            Linear
          </ToggleGroupItem>
          <ToggleGroupItem
            value="log"
            className="flex-1"
            disabled={whyNotLog !== null}
            title={whyNotLog ?? undefined}
          >
            Logarithmic
          </ToggleGroupItem>
        </ToggleGroup>
        {field("From")}
        {field("To")}
        <Button variant="outline" onClick={() => setRange(undefined)}>
          Fit this axis
        </Button>
      </PopoverContent>
    </Popover>
  )
}

function withRange(
  all: ChartView["y"],
  axis: string,
  range: Range | undefined
): ChartView["y"] {
  const others = { ...all }
  delete others[axis]
  return range ? { ...others, [axis]: range } : others
}
