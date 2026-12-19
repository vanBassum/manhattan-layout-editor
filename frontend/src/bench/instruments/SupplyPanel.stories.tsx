import type { Meta, StoryObj } from "@storybook/react-vite"
import { BatteryMedium } from "lucide-react"
import { fn } from "storybook/test"

import { SupplyPanel } from "@/bench/instruments/SupplyPanel"
import { Panel } from "@/bench/Panel"

/** A DC source on the bench, at the size it comes there: 5 by 4 cells. Here on the terminals of a 2N3904. */
const meta: Meta<typeof SupplyPanel> = {
  title: "Bench/SupplyPanel",
  component: SupplyPanel,
  decorators: [
    (Story, { args }) => (
      <div className="h-[256px] w-[320px] p-1.5">
        <Panel
          title={`${args.supply.name} · DC ${args.supply.kind === "voltage" ? "Voltage" : "Current"} Source`}
          icon={<BatteryMedium />}
          isMaximized={false}
          isActive={false}
          onToggleMaximized={fn()}
          onRemove={fn()}
          moveHandle={{}}
        >
          <Story />
        </Panel>
      </div>
    ),
  ],
  args: {
    supply: {
      name: "V1",
      kind: "voltage",
      value: 5,
      positive: "C",
      negative: "E",
    },
    terminals: ["B", "C", "E"],
    reading: null,
    isUnsaved: false,
    onChange: fn(),
  },
}
export default meta
type Story = StoryObj<typeof SupplyPanel>

/** Stopped: nothing is measured. */
export const Voltage: Story = {}
/** Running: the current it delivers into the collector. */
export const VoltageRunning: Story = {
  args: {
    reading: {
      name: "V1",
      kind: "voltage",
      volts: 5,
      amps: 1.62e-3,
      watts: 8.1e-3,
    },
  },
}
/** Changed, and not saved yet. */
export const VoltageUnsaved: Story = {
  args: { supply: { ...meta.args!.supply!, value: 12 }, isUnsaved: true },
}
/** Into the base, with the voltage that takes. */
export const CurrentRunning: Story = {
  args: {
    supply: {
      name: "I1",
      kind: "current",
      value: 10e-6,
      positive: "B",
      negative: "E",
    },
    reading: {
      name: "I1",
      kind: "current",
      volts: 0.652,
      amps: 10e-6,
      watts: 6.52e-6,
    },
  },
}
/** On an older version nothing can be changed. */
export const ReadOnly: Story = { args: { onChange: null } }
/** An end on a terminal that is no longer in the schematic: its name stays. */
export const TerminalGone: Story = {
  args: { supply: { ...meta.args!.supply!, positive: "VCC" } },
}
