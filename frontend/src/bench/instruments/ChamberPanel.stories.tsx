import type { Meta, StoryObj } from "@storybook/react-vite"
import { Thermometer } from "lucide-react"
import { fn } from "storybook/test"

import { ChamberPanel } from "@/bench/instruments/ChamberPanel"
import { Panel } from "@/bench/Panel"

/** The temperature chamber on the bench, at the size it comes there: 5 by 3 cells. */
const meta: Meta<typeof ChamberPanel> = {
  title: "Bench/ChamberPanel",
  component: ChamberPanel,
  decorators: [
    (Story) => (
      <div className="h-[192px] w-[320px] p-1.5">
        <Panel
          title="Temperature Chamber"
          icon={<Thermometer />}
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
    celsius: 25,
    reading: null,
    isUnsaved: false,
    sweptBy: null,
    onChange: fn(),
  },
}
export default meta
type Story = StoryObj<typeof ChamberPanel>

/** Nothing is measured yet. */
export const New: Story = {}
export const Measured: Story = { args: { celsius: 85, reading: 85 } }
/** A sweeper sets it; its own temperature counts again afterwards. */
export const Swept: Story = { args: { reading: 62.5, sweptBy: "S1" } }
/** On an older version: it cannot be changed. */
export const ReadOnly: Story = { args: { reading: 25, onChange: null } }
