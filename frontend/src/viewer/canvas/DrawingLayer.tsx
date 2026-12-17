import { cn } from "cn"
import { memo } from "react"

import type { Schemas } from "@/api/client"
import { colorOf } from "@/viewer/canvas/inks"
import type { DesignPart } from "@/viewer/design"
import { isSolid, viewOfLayer, type LayerViews } from "@/viewer/layers"

type Item = Schemas["DrawnItem"]

interface Props {
  items: Item[]
  layers: LayerViews
  /** The part with a line around it. */
  part: string | null
  /** Everything that is not on this net, or of the part, steps back. */
  net: string | null
  /** This part lights up with the voltages on its pins, and the rest fades. Then the net above does not count. */
  hovered?: DesignPart | null
  /** The stretches of wire that light up. */
  litTraces?: number[]
  /** Readings are never larger than this, in units of the drawing. What has no room at that size is left out. */
  maxReadingSize?: number
}

/** The drawing as the backend made it. It does not change by zooming, so it is not drawn again for that. */
export const DrawingLayer = memo(function DrawingLayer({
  items,
  layers,
  part,
  net,
  hovered = null,
  litTraces = none,
  maxReadingSize = Infinity,
}: Props) {
  return items.map((item, index) => {
    const layer = viewOfLayer(layers, item.layer)
    const textSize =
      item.type === "text" ? sizeOf(item, maxReadingSize) : undefined
    if (!layer.isVisible || textSize === null) {
      return null
    }
    const isSelected = part !== null && item.part === part
    const isLit =
      (hovered !== null && item.part === hovered.reference) ||
      (item.trace !== null && litTraces.includes(item.trace))
    const isItsVoltage =
      item.layer === "voltages" &&
      hovered?.pins.some((pin) => pin.net === item.net)
    const faded = hovered
      ? isLit || isItsVoltage
        ? 1
        : fadedAtHover
      : net !== null && item.net !== net && !isSelected
        ? dimmed
        : 1
    return (
      <DrawnItem
        key={index}
        item={item}
        textSize={textSize}
        isMarked={isSelected || isLit}
        opacity={layer.opacity * faded}
        isClickable={
          (item.part !== null || item.net !== null) && isSolid(layer)
        }
      />
    )
  })
})

const none: number[] = []

/** Null when there is no room for it. */
function sizeOf(
  { size, fitsUpTo }: Schemas["DrawnItemDrawnText"],
  maxReadingSize: number
) {
  if (fitsUpTo === null) {
    return size
  }
  const readingSize = Math.min(size, maxReadingSize)
  return readingSize <= fitsUpTo ? readingSize : null
}

const dimmed = 0.18
/** The mouse comes by often, so that is less of a change. */
const fadedAtHover = 0.6

const DrawnItem = memo(function DrawnItem({
  item,
  textSize,
  isMarked,
  opacity,
  isClickable,
}: {
  item: Item
  /** Only of a text. */
  textSize: number | undefined
  isMarked: boolean
  opacity: number
  isClickable: boolean
}) {
  return (
    <g
      data-part={item.part ?? undefined}
      data-net={item.net ?? undefined}
      data-trace={item.trace ?? undefined}
      className={cn(
        "transition-opacity duration-150",
        isClickable ? "cursor-pointer" : "pointer-events-none"
      )}
      opacity={opacity < 1 ? opacity : undefined}
    >
      {item.part === null && item.net !== null && item.trace === null && (
        <title>{item.net}</title>
      )}
      <Shape item={item} textSize={textSize} isMarked={isMarked} />
    </g>
  )
})

/** What is selected or pointed at stands out on a board too, where that is a hairline. */
const selectedWidth = 0.15

function Shape({
  item,
  textSize,
  isMarked,
}: {
  item: Item
  textSize: number | undefined
  isMarked: boolean
}) {
  const outline =
    item.type !== "text" && item.stroke
      ? isMarked
        ? {
            stroke: "var(--selection)",
            strokeWidth: Math.max(selectedWidth, item.strokeWidth),
          }
        : { stroke: colorOf(item.stroke), strokeWidth: item.strokeWidth }
      : undefined
  switch (item.type) {
    case "path": {
      const path = pathOf(item)
      return (
        <>
          <path
            d={path}
            fill={colorOf(item.fill)}
            fillRule="evenodd"
            {...outline}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {item.fill === null && <ClickableLine path={path} />}
        </>
      )
    }
    case "circle":
      return (
        <circle
          cx={item.center[0]}
          cy={item.center[1]}
          r={item.radius}
          fill={colorOf(item.fill)}
          {...outline}
        />
      )
    case "text":
      return (
        <text
          x={item.position[0]}
          y={item.position[1]}
          fontSize={textSize}
          fill={colorOf(item.ink)}
          textAnchor={item.anchor}
        >
          {item.text}
        </text>
      )
  }
}

/** A line is too thin to click on. */
function ClickableLine({ path }: { path: string }) {
  return (
    <path
      d={path}
      fill="none"
      stroke="transparent"
      strokeWidth={10}
      vectorEffect="non-scaling-stroke"
    />
  )
}

const pathOf = ({ lines, closed }: Schemas["DrawnItemDrawnPath"]) =>
  lines
    .map(
      (points) =>
        `M${points.map((point) => point.join(" ")).join("L")}${closed ? "Z" : ""}`
    )
    .join("")
