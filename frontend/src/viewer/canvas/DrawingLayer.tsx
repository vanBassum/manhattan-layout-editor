import { memo } from "react"

import type { Schemas } from "@/api/client"
import { colorOf } from "@/viewer/canvas/inks"
import { isSolid, viewOfLayer, type LayerViews } from "@/viewer/layers"

type Item = Schemas["DrawnItem"]

interface Props {
  items: Item[]
  layers: LayerViews
  /** The part with a line around it. */
  part: string | null
  /** Everything that is not on this net, or of the part, steps back. */
  net: string | null
}

/** The drawing as the backend made it. It does not change by zooming, so it is not drawn again for that. */
export const DrawingLayer = memo(function DrawingLayer({
  items,
  layers,
  part,
  net,
}: Props) {
  return items.map((item, index) => {
    const layer = viewOfLayer(layers, item.layer)
    if (!layer.isVisible) {
      return null
    }
    const isSelected = part !== null && item.part === part
    const isDimmed = net !== null && item.net !== net && !isSelected
    return (
      <DrawnItem
        key={index}
        item={item}
        isSelected={isSelected}
        opacity={layer.opacity * (isDimmed ? dimmed : 1)}
        isClickable={
          (item.part !== null || item.net !== null) && isSolid(layer)
        }
      />
    )
  })
})

const dimmed = 0.18

const DrawnItem = memo(function DrawnItem({
  item,
  isSelected,
  opacity,
  isClickable,
}: {
  item: Item
  isSelected: boolean
  opacity: number
  isClickable: boolean
}) {
  return (
    <g
      data-part={item.part ?? undefined}
      data-net={item.net ?? undefined}
      className={isClickable ? "cursor-pointer" : "pointer-events-none"}
      opacity={opacity < 1 ? opacity : undefined}
    >
      {item.part === null && item.net !== null && <title>{item.net}</title>}
      <Shape item={item} isSelected={isSelected} />
    </g>
  )
})

/** The outline of what is selected stands out on a board too, where that is a hairline. */
const selectedWidth = 0.15

function Shape({ item, isSelected }: { item: Item; isSelected: boolean }) {
  const outline =
    item.type !== "text" && item.stroke
      ? isSelected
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
          fontSize={item.size}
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
