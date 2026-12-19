import type { Meta, StoryObj } from "@storybook/react-vite"
import { Gauge } from "lucide-react"
import { fn } from "storybook/test"

import { MeterPanel } from "@/bench/instruments/MeterPanel"
import { Panel } from "@/bench/Panel"

/** A multimeter on the bench, at the size it comes there: 4 by 2 cells. Here on the terminals of a 2N3904. */
const meta: Meta<typeof MeterPanel> = {
  title: "Bench/MeterPanel",
  component: MeterPanel,
  decorators: [
    (Story, { args }) => (
      <div className="h-[128px] w-[256px] p-1.5">
        <Panel
          title={`${args.meter.name} · Multimeter`}
          icon={<Gauge />}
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
    meter: { name: "M1", positive: "B", negative: "E" },
    terminals: ["B", "C", "E"],
    reading: null,
    onChange: fn(),
  },
}
export default meta
type Story = StoryObj<typeof MeterPanel>

/** Stopped: nothing is measured. */
export const Stopped: Story = {}
/** Running: the base-emitter voltage of the transistor. */
export const Running: Story = {
  args: { reading: { name: "M1", volts: 0.6775 } },
}
/** Running, but one end is on a net without parts. */
export const NothingOnTheNet: Story = {
  args: { reading: { name: "M1", volts: null } },
}
/** On an older version: it cannot be changed. */
export const ReadOnly: Story = {
  args: { reading: { name: "M1", volts: 0.6775 }, onChange: null },
}
