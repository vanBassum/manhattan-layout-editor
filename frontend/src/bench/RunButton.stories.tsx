import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"

import { RunButton } from "@/bench/RunButton"

/** In the header, beside Save. */
const meta: Meta<typeof RunButton> = {
  title: "Bench/RunButton",
  component: RunButton,
  args: { isRunning: false, onToggle: fn() },
}
export default meta
type Story = StoryObj<typeof RunButton>

export const Stopped: Story = {}
export const Running: Story = { args: { isRunning: true } }
