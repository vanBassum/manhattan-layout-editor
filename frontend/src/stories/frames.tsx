import type { Decorator } from "@storybook/react-vite"
import { useState } from "react"

import { FloatingWindow, type Floating } from "@/chart/ChartPanel"
import { FloatingLayer } from "@/components/FloatingPanel"
import { Button } from "@/components/ui/button"
import type { ShownChannel } from "@/viewer/simulation/channels/channelChart"

/**
 * Only for stories: where a component lives in the app, without the app. A side panel is an aside, as in SidePanel,
 * so that help cards open from its edge the way they do there.
 */
export const inPanel: Decorator = (Story) => (
  <div className="flex justify-end">
    <aside className="w-80 rounded-lg border bg-card p-3 text-ui">
      <Story />
    </aside>
  </div>
)

/** A graph's place: the room that windows float in. */
export const inGraph: Decorator = (Story) => (
  <div className="relative h-[420px] overflow-hidden rounded-lg border bg-card text-ui">
    <Story />
  </div>
)

/** For anything small that sits on a card. */
export const onCard: Decorator = (Story) => (
  <div className="inline-block rounded-lg border bg-card p-3 text-ui">
    <Story />
  </div>
)

/** One panel of a graph in its window, as ChartPanel shows it. Closed, a button brings it back. */
export function ShownPanel({
  panel,
  storageKey,
}: {
  panel: Floating
  storageKey: string
}) {
  const [isShown, setIsShown] = useState(true)
  return (
    <FloatingLayer storageKey={storageKey}>
      {isShown && panel.content !== null ? (
        <FloatingWindow panel={panel} onClose={() => setIsShown(false)} />
      ) : (
        <Button
          variant="outline"
          className="pointer-events-auto m-3"
          onClick={() => setIsShown(true)}
        >
          {panel.icon}
          {panel.content === null
            ? "Nothing to show yet"
            : `Show ${panel.title}`}
        </Button>
      )}
    </FloatingLayer>
  )
}

/** Channels of an amplifier, in the colours of the palette. */
export const channelsOfAnAmplifier: ShownChannel[] = [
  {
    key: "VIN",
    title: "VIN",
    unit: "V",
    look: { hue: 0, isHidden: false, perDivision: null, offset: 0 },
  },
  {
    key: "OUT",
    title: "OUT",
    unit: "V",
    look: { hue: 1, isHidden: false, perDivision: null, offset: 0 },
  },
]
