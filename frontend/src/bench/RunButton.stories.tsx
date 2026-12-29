import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"

import { RunButton } from "@/bench/RunButton"

/** In the header, beside Save. */
const meta: Meta<typeof RunButton> = {
  title: "Bench/RunButton",
  component: RunButton,
  args: { isDisabled: false, onRun: fn() },
}
export default meta
type Story = StoryObj<typeof RunButton>

export const Default: Story = {}
/** A sweeper is running. */
export const Disabled: Story = { args: { isDisabled: true } }
