import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"

import { ZoomControls } from "@/bench/ZoomControls"
import { zoomLevels } from "@/bench/view"

/** In the bottom right corner of the bench. The percentage goes back to 100%. */
const meta: Meta<typeof ZoomControls> = {
  title: "Bench/ZoomControls",
  component: ZoomControls,
  args: {
    scale: 1,
    onZoomOut: fn(),
    onZoomIn: fn(),
    onReset: fn(),
    onFit: fn(),
    wheelZooms: false,
    onToggleWheel: fn(),
  },
}
export default meta
type Story = StoryObj<typeof ZoomControls>

export const AtHundredPercent: Story = {}
export const ZoomedIn: Story = { args: { scale: 1.5 } }
/** As far out as it goes: Zoom out is off. */
export const AtTheLeast: Story = { args: { scale: zoomLevels[0] } }
/** As far in as it goes: Zoom in is off. */
export const AtTheMost: Story = { args: { scale: zoomLevels.at(-1)! } }
/** The wheel zooms the bench, over the panels too. */
export const WheelZooms: Story = { args: { wheelZooms: true } }
