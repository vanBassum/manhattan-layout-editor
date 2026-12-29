import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"

import { suggestionsOf } from "@/bench/instruments/formulas"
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
  startFormula: "",
  endFormula: "",
  pointsFormula: "",
}
/** With a source to name, and a formula that gives this. */
const giving = (value: number) => ({
  names: suggestionsOf([{ name: "IC.Current", detail: "1 mA" }]),
  workOut: () => ({ value, unit: "A", problem: null }),
})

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
    now: sweeper,
    formulas: { start: giving(1e-6), end: giving(1e-3), points: giving(31) },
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
/** The range follows from what a source is set to; pointing at a field says what that gives. */
export const WithFormulas: Story = {
  args: {
    sweeper: {
      ...sweeper,
      startFormula: "IC.Current / 1000",
      endFormula: "IC.Current",
    },
  },
}
/** The source that a formula names is gone. */
export const FormulaWithoutValue: Story = {
  args: {
    sweeper: { ...sweeper, endFormula: "IC.Current" },
    now: null,
    formulas: {
      ...meta.args!.formulas!,
      end: {
        names: [],
        workOut: () => ({
          value: null,
          unit: "A",
          problem: 'There is no setting "IC.Current".',
        }),
      },
    },
  },
}
const alongE12: Sweeper = { ...sweeper, isLog: false, series: "e12" }
/** Along round numbers: how many points that gives is at the bottom. */
export const Series: Story = { args: { sweeper: alongE12, now: alongE12 } }
/** Just put on the bench: no formula names it yet. */
export const New: Story = {
  args: { sweeper: newSweeper([]), now: newSweeper([]), isUsed: false },
}
const fromZero = { ...sweeper, start: 0 }
export const ZeroOnLog: Story = { args: { sweeper: fromZero, now: fromZero } }

export const Failed: Story = {
  args: { failure: "The simulator found no operating point." },
}

/** On an older version: it can run, but not be changed. */
export const ReadOnly: Story = { args: { onChange: null } }
