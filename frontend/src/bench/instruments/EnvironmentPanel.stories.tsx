import type { Meta, StoryObj } from "@storybook/react-vite"
import { Thermometer } from "lucide-react"
import { fn } from "storybook/test"

import { EnvironmentPanel } from "@/bench/instruments/EnvironmentPanel"
import { suggestionsOf } from "@/bench/instruments/formulas"
import { Panel } from "@/bench/Panel"

/** With a source to name, and a formula that gives this. */
const settled = (value: number) => ({
  names: suggestionsOf([{ name: "V1.Voltage", detail: "5 V" }]),
  workOut: () => ({ value, unit: "°C", problem: null }),
})

/** The environment on the bench, at the size it comes there: 5 by 3 cells. */
const meta: Meta<typeof EnvironmentPanel> = {
  title: "Bench/EnvironmentPanel",
  component: EnvironmentPanel,
  decorators: [
    (Story) => (
      <div className="h-[192px] w-[320px] p-1.5">
        <Panel
          title="Environment"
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
    environment: { celsius: 25, formula: "" },
    formulas: settled(25),
    reading: null,
    isUnsaved: false,

    onChange: fn(),
  },
}
export default meta
type Story = StoryObj<typeof EnvironmentPanel>

/** Nothing is measured yet. */
export const New: Story = {}
export const Measured: Story = {
  args: { environment: { celsius: 85, formula: "" }, reading: 85 },
}
/** The temperature follows from what a source is set to. */
export const WithFormula: Story = {
  args: {
    environment: { celsius: 25, formula: "V1.Voltage / 1 V * 10 °C" },
    formulas: settled(50),
  },
}
/** The formula gives a temperature that the environment does not reach. */
export const FormulaOutOfRange: Story = {
  args: {
    environment: { celsius: 25, formula: "V1.Voltage / 1 V * 100 °C" },
    formulas: {
      ...settled(0),
      workOut: () => ({
        value: null,
        unit: "°C",
        problem:
          "This gives 500 °C, which Environment.Temperature cannot be set to.",
      }),
    },
  },
}

/** On an older version: it cannot be changed. */
export const ReadOnly: Story = { args: { reading: 25, onChange: null } }
