import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"

import { RunControls } from "@/bench/RunControls"

/** In the header, beside Save. */
const meta: Meta<typeof RunControls> = {
  title: "Bench/RunControls",
  component: RunControls,

  args: {
    isSweeping: false,
    hasPoints: true,
    onRun: fn(),
    onStop: fn(),
    onClear: fn(),
  },
}
export default meta
type Story = StoryObj<typeof RunControls>

export const Default: Story = {}
/** No plotter has a point yet. */
export const NothingToClear: Story = { args: { hasPoints: false } }
/** A sweeper is running. */
export const Sweeping: Story = { args: { isSweeping: true } }
