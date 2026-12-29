import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"

import { SweeperPanel } from "@/bench/instruments/SweeperPanel"
import { targetsOf, type Sweeper } from "@/bench/instruments/sweepers"

const sweeper: Sweeper = {
  name: "S1",
  target: "IB.Current",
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
    targets: targetsOf(
      [
        {
          name: "VCE",
          kind: "voltage",
          value: 1,
          formula: "",
          positive: "C",
          negative: "E",
        },
        {
          name: "IB",
          kind: "current",
          value: 1e-6,
          formula: "",
          positive: "B",
          negative: "E",
        },
      ],
      true
    ),
    progress: null,
    failure: null,
    isBusy: false,
    onRun: fn(),
    onStop: fn(),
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
/** Just put on the bench: nothing is chosen yet. */
export const New: Story = {
  args: { sweeper: { ...sweeper, target: "", start: 0, end: 1, isLog: false } },
}
export const ZeroOnLog: Story = { args: { sweeper: { ...sweeper, start: 0 } } }
/** The source it changed is no longer on the bench. */
export const UnknownTarget: Story = {
  args: { sweeper: { ...sweeper, target: "I1.Current" } },
}
export const Failed: Story = {
  args: { failure: "The simulator found no operating point." },
}
export const OtherIsRunning: Story = { args: { isBusy: true } }
/** On an older version: it can run, but not be changed. */
export const ReadOnly: Story = { args: { onChange: null } }
