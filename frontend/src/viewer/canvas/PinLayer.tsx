import { memo } from "react"

import type { DesignPart, DesignPin } from "@/viewer/design"

interface Props {
  parts: DesignPart[]
  /** Which pins get a ring around them: those of this net, and this one. */
  net: string | null
  pin: DesignPin | null
}

/** Where every part connects, to point at and to light up. */
export const PinLayer = memo(function PinLayer({ parts, net, pin }: Props) {
  return parts.flatMap((part) =>
    part.pins.map((p) => {
      const [x, y] = p.at
      const name = `${part.reference}.${p.number}`
      return (
        <g
          key={name}
          data-part={part.reference}
          data-pin={p.number}
          className="cursor-pointer"
        >
          <title>{p.net ? `${name} · ${p.net}` : name}</title>
          {p.from && (
            <line
              x1={p.from[0]}
              y1={p.from[1]}
              x2={x}
              y2={y}
              stroke="transparent"
              strokeWidth={0.9}
            />
          )}
          <circle cx={x} cy={y} r={0.45} fill="transparent" />
          {(p === pin || (net !== null && p.net === net)) && (
            <circle
              cx={x}
              cy={y}
              r={p.from ? 0.65 : 0.4}
              data-ring
              fill="none"
              stroke="var(--selection)"
              strokeWidth={p === pin ? 3 : 1.5}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </g>
      )
    })
  )
})
