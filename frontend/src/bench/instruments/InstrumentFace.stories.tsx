import type { Meta, StoryObj } from "@storybook/react-vite"
import { Gauge } from "lucide-react"
import { fn } from "storybook/test"

import { QuantityInput } from "@/bench/instruments/fields"
import {
  Choice,
  InstrumentFace,
  Setting,
} from "@/bench/instruments/InstrumentFace"
import { TerminalPair } from "@/bench/instruments/TerminalPair"
import { Panel } from "@/bench/Panel"

/**
 * The face every instrument has: what it reads at the top, the settings below it with their names on the left. Here
 * a made-up instrument with a choice of three, a number and its terminals.
 */
const meta: Meta<typeof InstrumentFace> = {
  title: "Bench/InstrumentFace",
  component: InstrumentFace,
  decorators: [
    (Story, { parameters }) => (
      <div
        className="p-1.5"
        style={{ width: 320, height: (parameters.height as number) ?? 256 }}
      >
        <Panel
          title="X1 · Instrument"
          icon={<Gauge />}
          isMaximized={false}
          isActive={false}
          onToggleMaximized={fn()}
          moveHandle={{}}
        >
          <Story />
        </Panel>
      </div>
    ),
  ],
  args: {
    readings: [
      { label: "Voltage of X1", text: "5 V" },
      { label: "Current of X1", text: "1.45 mA" },
    ],

    children: (
      <>
        <Setting name="Shape">
          <Choice
            label="Shape of X1"
            value="sine"
            options={[
              { value: "sine", name: "Sine" },
              { value: "square", name: "Square" },
              { value: "triangle", name: "Triangle" },
            ]}
            onChange={fn()}
          />
        </Setting>
        <Setting name="Voltage">
          <QuantityInput
            label="Voltage of X1"
            value={5}
            unit="V"
            formula=""
            formulas={{
              names: [],
              workOut: () => ({
                value: null,
                unit: "",
                problem: "This is no number.",
              }),
            }}
            onSet={fn()}
          />
        </Setting>
        <TerminalPair
          name="X1"
          positive="C"
          negative="E"
          terminals={["B", "C", "E"]}
          onChange={fn()}
        />
      </>
    ),
  },
}
export default meta
type Story = StoryObj<typeof InstrumentFace>

export const Default: Story = {}
/** Nothing measured yet. */
export const Stopped: Story = {
  args: {
    readings: [
      { label: "Voltage of X1", text: null },
      { label: "Current of X1", text: null },
    ],
  },
}
/** Too low for all its settings: the last go, and what it reads stays. */
export const Small: Story = { parameters: { height: 128 } }
