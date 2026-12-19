import type { Meta, StoryObj } from "@storybook/react-vite"
import { Box } from "lucide-react"
import { useState } from "react"

import { Board, type BoardItem } from "@/bench/Board"
import { place, type Placement } from "@/bench/layout"

const start: Placement[] = [
  { id: "a", x: 0, y: 0, w: 16, h: 12 },
  { id: "b", x: 16, y: 0, w: 8, h: 5 },
]

/** The board with its own state, so that dragging and resizing work here too. */
function Playground({ layout: initial }: { layout: Placement[] }) {
  const [layout, setLayout] = useState(initial)
  const [maximizedId, setMaximizedId] = useState<string | null>(null)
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
      />
    </div>
  )
}

/**
 * The grid of 24 by 12 cells that fills the screen. Drag a title bar to move, any side or corner to resize; a double click
 * on the title fills the board.
 */
const meta: Meta<typeof Playground> = {
  title: "Bench/Board",
  component: Playground,
  parameters: { layout: "fullscreen" },
  args: { layout: start },
}
export default meta
type Story = StoryObj<typeof Playground>

/** The circuit with one panel beside it. */
export const Default: Story = {}
/** The bench as a project first gets it: the circuit, and room beside it. */
export const OnePanel: Story = { args: { layout: [start[0]] } }
export const Empty: Story = { args: { layout: [] } }
