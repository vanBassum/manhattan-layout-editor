import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"

import { InstrumentBar } from "@/bench/instruments/InstrumentBar"

/** Above the bench. Each instrument can be clicked, or dragged to its place on the bench. */
const meta: Meta<typeof InstrumentBar> = {
  title: "Bench/InstrumentBar",
  component: InstrumentBar,
  decorators: [
    (Story) => (
      <div className="bg-muted p-3">
        <Story />
      </div>
    ),
  ],
  args: { whyNot: () => null, onAdd: fn() },
}
export default meta
type Story = StoryObj<typeof InstrumentBar>

export const Default: Story = {}
/** Without two terminals there is nothing to connect an instrument to. */
export const NoTerminals: Story = {
  args: { whyNot: () => "Put two terminals in the schematic first." },
}
/** There is an environment already, and one is all there can be. */
export const HasEnvironment: Story = {
  args: {
    whyNot: (instrument) =>
      instrument === "Environment" ? "There is an environment already." : null,
  },
}
