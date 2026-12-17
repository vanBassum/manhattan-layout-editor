import type { ReactNode } from "react"

import {
  isAbout,
  keyOf,
  titleOf,
  type CardSubject,
  type ChangeCards,
  type OpenCard,
} from "@/viewer/canvas/cards"
import { cardWidth, ProbeCard } from "@/viewer/canvas/ProbeCard"
import type { View } from "@/viewer/canvas/useView"
import type { Design, WireStretch } from "@/viewer/design"

interface Props {
  cards: OpenCard[]
  onChange: ChangeCards
  design: Design
  wires: WireStretch[]
  view: View
  about: (subject: CardSubject, isOpen: boolean) => ReactNode
  isWarned: (subject: CardSubject) => boolean
}

/** The cards that stay open, each with a line to what it is about. */
export function ProbeCards({
  cards,
  onChange,
  design,
  wires,
  view: { view, size },
  about,
  isWarned,
}: Props) {
  const shown = cards.flatMap((card) => {
    const name = titleOf(card.subject, design.parts, wires)
    return name
      ? [{ card, ...name, at: onScreen(card.at), from: onScreen(card.from) }]
      : []
  })
  function onScreen([x, y]: [number, number]) {
    return { x: view.x + x * view.scale, y: view.y + y * view.scale }
  }

  return (
    <>
      <svg
        aria-hidden
        width={size.width}
        height={size.height}
        className="pointer-events-none absolute inset-0 z-[5]"
      >
        {shown.map(({ card, at, from }) => (
          <g key={keyOf(card.subject)} className="stroke-primary/60">
            <line
              x1={from.x}
              y1={from.y}
              x2={at.x + cardWidth / 2}
              y2={at.y + 14}
              strokeDasharray="3 3"
            />
            <circle
              cx={from.x}
              cy={from.y}
              r={3}
              className="fill-primary stroke-none"
            />
          </g>
        ))}
      </svg>
      {shown.map(({ card, title, subtitle, at }) => (
        <ProbeCard
          key={keyOf(card.subject)}
          title={title}
          subtitle={subtitle}
          isWarned={isWarned(card.subject)}
          at={at}
          onMove={(dx, dy) =>
            onChange((all) =>
              all.map((other) =>
                isAbout(other, card.subject)
                  ? {
                      ...other,
                      at: [
                        other.at[0] + dx / view.scale,
                        other.at[1] + dy / view.scale,
                      ],
                    }
                  : other
              )
            )
          }
          onClose={() =>
            onChange((all) =>
              all.filter((other) => !isAbout(other, card.subject))
            )
          }
        >
          {about(card.subject, true)}
        </ProbeCard>
      ))}
    </>
  )
}
