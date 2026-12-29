import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"

import { settingsArea } from "@/bench/instruments/InstrumentFace"
import { TerminalPair } from "@/bench/instruments/TerminalPair"

/** The two ends of an instrument, as in the panels of the DC Source and the multimeter. */
const meta: Meta<typeof TerminalPair> = {
  title: "Bench/TerminalPair",
  component: TerminalPair,
  decorators: [
    (Story) => (
      <div className={`w-[240px] ${settingsArea}`}>
        <Story />
      </div>
    ),
  ],
  args: {
    name: "M1",
    positive: "C",
    negative: "E",
    terminals: ["B", "C", "E", "GND"],
    onChange: fn(),
  },
}
export default meta
type Story = StoryObj<typeof TerminalPair>

export const Default: Story = {}
export const ReadOnly: Story = { args: { onChange: null } }
/** The terminal of an end is gone from the schematic. */
export const TerminalGone: Story = { args: { positive: "OUT" } }
