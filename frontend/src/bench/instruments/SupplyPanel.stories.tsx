import type { Meta, StoryObj } from "@storybook/react-vite"
import { BatteryMedium } from "lucide-react"
import { fn } from "storybook/test"

import { suggestionsOf } from "@/bench/instruments/formulas"
import { SupplyPanel } from "@/bench/instruments/SupplyPanel"
import { Panel } from "@/bench/Panel"

/** With what a formula can name, and what it gives. */
const formulas = {
  names: suggestionsOf([
    { name: "IC.Current", detail: "1 mA" },
    { name: "S1.Value", detail: "0 A" },
    { name: "Environment.Temperature", detail: "25 °C" },
  ]),
  workOut: () => ({ value: 1e-4, unit: "A", problem: null }),
}

/** A DC source on the bench, at the size it comes there: 5 by 4 cells. Here on the terminals of a 2N3904. */
const meta: Meta<typeof SupplyPanel> = {
  title: "Bench/SupplyPanel",
  component: SupplyPanel,
  decorators: [
    (Story, { args }) => (
      <div className="h-[256px] w-[320px] p-1.5">
        <Panel
          title={`${args.supply.name} · DC Source`}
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
      formula: "",
      positive: "C",
      negative: "E",
    },
    terminals: ["B", "C", "E"],
    reading: null,
    isUnsaved: false,
    formulas,

    onChange: fn(),
  },
}
export default meta
type Story = StoryObj<typeof SupplyPanel>

/** Keeping a voltage, stopped: nothing is measured. */
export const Voltage: Story = {}
/** Running: 5 V on the collector, and the current that takes. */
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
/** Keeping a current: 10 µA into the base, and the voltage that takes. A source that was stored as I1 stays I1. */
export const CurrentRunning: Story = {
  args: {
    supply: {
      name: "I1",
      kind: "current",
      value: 10e-6,
      formula: "",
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
const base = {
  name: "IB",
  kind: "current" as const,
  value: 1e-3,
  formula: "IC.Current / 10",
  positive: "B",
  negative: "E",
}
/** The current follows from what another source is set to; pointing at it says what that gives. */
export const WithFormula: Story = { args: { supply: base } }
/** The source that the formula names is gone. */
export const FormulaWithoutValue: Story = {
  args: {
    supply: base,
    formulas: {
      ...formulas,
      workOut: () => ({
        value: null,
        unit: "A",
        problem: 'There is no setting "IC.Current".',
      }),
    },
  },
}

/** On an older version nothing can be changed. */
export const ReadOnly: Story = { args: { onChange: null } }
/** An end on a terminal that is no longer in the schematic: its name stays. */
export const TerminalGone: Story = {
  args: { supply: { ...meta.args!.supply!, positive: "VCC" } },
}
