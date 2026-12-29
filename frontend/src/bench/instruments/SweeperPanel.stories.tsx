import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"

import { SweeperPanel } from "@/bench/instruments/SweeperPanel"
import { newSweeper, type Sweeper } from "@/bench/instruments/sweepers"

const sweeper: Sweeper = {
  name: "S1",
  quantity: "current",
  start: 1e-6,
  end: 1e-3,
  points: 31,
  isLog: true,
  series: null,
}

/** On the bench, 5 by 5 cells. */
const meta: Meta<typeof SweeperPanel> = {
  title: "Bench/SweeperPanel",
  component: SweeperPanel,
  decorators: [
    (Story) => (
      <div className="@container-size h-[284px] w-[320px] border bg-card">
        <Story />
      </div>
    ),
  ],
  args: {
    sweeper,
    isUsed: true,
    progress: null,
    failure: null,
    onChange: fn(),
  },
}
export default meta
type Story = StoryObj<typeof SweeperPanel>

export const Ready: Story = {}
export const Running: Story = {
  args: { progress: { step: 12, steps: 31, value: 12.6e-6 } },
}
/** Along round numbers: how many points that gives is at the bottom. */
export const Series: Story = {
  args: { sweeper: { ...sweeper, isLog: false, series: "e12" } },
}
/** Just put on the bench: no formula names it yet. */
export const New: Story = {
  args: { sweeper: newSweeper([]), isUsed: false },
}
export const ZeroOnLog: Story = { args: { sweeper: { ...sweeper, start: 0 } } }

export const Failed: Story = {
  args: { failure: "The simulator found no operating point." },
}

/** On an older version: it can run, but not be changed. */
export const ReadOnly: Story = { args: { onChange: null } }
