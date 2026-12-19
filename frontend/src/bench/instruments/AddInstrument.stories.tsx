import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"

import { AddInstrument } from "@/bench/instruments/AddInstrument"

/** In the bottom right corner of the bench, beside the zoom. It opens upwards. */
const meta: Meta<typeof AddInstrument> = {
  title: "Bench/AddInstrument",
  component: AddInstrument,
  decorators: [
    (Story) => (
      <div className="flex h-[200px] items-end justify-end bg-muted p-3">
        <Story />
      </div>
    ),
  ],
  args: { why: null, onAdd: fn() },
}
export default meta
type Story = StoryObj<typeof AddInstrument>

export const Default: Story = {}
/** Without two terminals there is nothing to connect an instrument to. */
export const NoTerminals: Story = {
  args: { why: "Put two terminals in the schematic first." },
}
