import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"

import { Panel } from "@/bench/Panel"
import { SchematicIcon } from "@/shell/SchematicIcon"

/** The frame around what stands on the bench. */
const meta: Meta<typeof Panel> = {
  title: "Bench/Panel",
  component: Panel,
  decorators: [
    (Story) => (
      <div className="h-[260px] w-[420px]">
        <Story />
      </div>
    ),
  ],
  args: {
    title: "Schematic",
    icon: <SchematicIcon />,
    isMaximized: false,
    isActive: false,
    onToggleMaximized: fn(),
    moveHandle: {},
    children: <p className="p-3 text-sm text-muted-foreground">Content</p>,
  },
}
export default meta
type Story = StoryObj<typeof Panel>

export const Default: Story = {}
export const BeingDragged: Story = { args: { isActive: true } }
/** Filling the bench for a while: it cannot be moved then. */
export const Maximized: Story = { args: { isMaximized: true } }
/** A long title is cut off, the button stays. */
export const LongTitle: Story = {
  args: { title: "Schematic of the amplifier with its power supply" },
}
/** An instrument can be taken off the bench again; the schematic cannot. */
export const Removable: Story = {
  args: { title: "V1 · DC Voltage Source", onRemove: fn() },
}
/** A drawing on a bench zoomed out to 50%: laid out as at 100%, drawn at half the size. */
export const ContentZoomedOut: Story = { args: { contentScale: 0.5 } }
/** An instrument, whose name can be changed in the title bar. */
export const Renamable: Story = {
  args: {
    title: "V1 · DC Source",
    name: { value: "V1", taken: ["V1"], onRename: fn() },
    onRemove: fn(),
  },
}
