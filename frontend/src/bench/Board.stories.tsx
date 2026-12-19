import type { Meta, StoryObj } from "@storybook/react-vite"
import { Box } from "lucide-react"
import { useState } from "react"

import { Board, type BoardItem } from "@/bench/Board"
import { place, type Placement } from "@/bench/layout"
import { startView } from "@/bench/view"
import type { Viewport } from "@/viewer/canvas/viewport"

const start: Placement[] = [
  { id: "a", x: 0, y: 0, w: 14, h: 10 },
  { id: "b", x: 14, y: 0, w: 6, h: 4 },
]

/** The board with its own state, so that dragging, resizing, zooming and moving work here too. */
function Playground({
  layout: initial,
  view: initialView,
  maximizedId: initialMaximized,
}: {
  layout: Placement[]
  view: Viewport
  maximizedId: string | null
}) {
  const [layout, setLayout] = useState(initial)
  const [view, setView] = useState(initialView)
  const [maximizedId, setMaximizedId] = useState(initialMaximized)
  const [wheelZooms, setWheelZooms] = useState(false)
  const items: BoardItem[] = layout.map((placement) => ({
    placement,
    title: `Panel ${placement.id.toUpperCase()}`,
    icon: <Box />,
    content: (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        {placement.w} × {placement.h} cells
      </div>
    ),
  }))
  return (
    <div className="h-[600px]">
      <Board
        items={items}
        maximizedId={maximizedId}
        onPlace={(id, to) => setLayout((now) => place(now, id, to))}
        onToggleMaximized={(id) =>
          setMaximizedId((m) => (m === id ? null : id))
        }
        view={view}
        onView={setView}
        wheelZooms={wheelZooms}
        onToggleWheel={() => setWheelZooms((now) => !now)}
      />
    </div>
  )
}

/**
 * Square cells of 64 pixels at 100%, as far as you go to the right and down. Drag the bench to move it, the wheel zooms
 * it; drag a title bar to move a panel, any side or corner to resize; a double click on the title fills the bench.
 */
const meta: Meta<typeof Playground> = {
  title: "Bench/Board",
  component: Playground,
  parameters: { layout: "fullscreen" },
  args: { layout: start, view: startView, maximizedId: null },
}
export default meta
type Story = StoryObj<typeof Playground>

/** The circuit with one panel beside it, at 100%. */
export const Default: Story = {}
/** Zoomed out: the panels keep their size in cells, the cells get smaller; what is on them keeps its size. */
export const ZoomedOut: Story = { args: { view: { x: 16, y: 16, scale: 0.5 } } }
/** One panel fills what is in view, for a while; the zoom buttons wait. */
export const Maximized: Story = { args: { maximizedId: "a" } }
/** The bench as a project first gets it: the circuit, and room beside it. */
export const OnePanel: Story = { args: { layout: [start[0]] } }
export const Empty: Story = { args: { layout: [] } }
