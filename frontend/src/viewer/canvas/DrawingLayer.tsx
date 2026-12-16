import { memo } from "react"

import type { Schemas } from "@/api/client"
import { colorOf } from "@/viewer/canvas/inks"

type Item = Schemas["DrawnItem"]

interface Props {
  items: Item[]
  /** Everything that does not belong to this part or net steps back. Both null: everything is equally clear. */
  part: string | null
  net: string | null
}

/** The drawing as the backend made it. It does not change by zooming, so it is not drawn again for that. */
export const DrawingLayer = memo(function DrawingLayer({
  items,
  part,
  net,
}: Props) {
  const highlighting = part !== null || net !== null
  return items.map((item, index) => (
    <DrawnItem
      key={index}
      item={item}
      dimmed={
        highlighting &&
        !(part !== null && item.part === part) &&
        !(net !== null && item.net === net)
      }
    />
  ))
})

const DrawnItem = memo(function DrawnItem({
  item,
  dimmed,
}: {
  item: Item
  dimmed: boolean
}) {
  return (
    <g
      data-part={item.part ?? undefined}
      data-net={item.net ?? undefined}
      className={
        item.part === null && item.net === null
          ? "pointer-events-none"
          : "cursor-pointer"
      }
      opacity={dimmed ? 0.18 : undefined}
    >
      {item.part === null && item.net !== null && <title>{item.net}</title>}
      <Shape item={item} />
    </g>
  )
})

function Shape({ item }: { item: Item }) {
  switch (item.type) {
    case "path": {
      const path = pathOf(item)
      return (
        <>
          <path
            d={path}
            fill={colorOf(item.fill)}
            fillRule="evenodd"
            stroke={colorOf(item.stroke)}
            strokeWidth={item.strokeWidth}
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
          stroke={colorOf(item.stroke)}
          strokeWidth={item.strokeWidth}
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
