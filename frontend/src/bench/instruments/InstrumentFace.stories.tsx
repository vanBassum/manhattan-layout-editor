import type { Meta, StoryObj } from "@storybook/react-vite"
import { Gauge } from "lucide-react"
import { fn } from "storybook/test"

import { Choice, InstrumentFace } from "@/bench/instruments/InstrumentFace"
import { TerminalPair } from "@/bench/instruments/TerminalPair"
import { Panel } from "@/bench/Panel"
import { Field } from "@/components/Field"
import { NumberField } from "@/components/NumberField"

/**
 * The face every instrument has: what it reads at the top, the settings below it with their names on the left. Here
 * a made-up instrument with a choice of three and a number, and its terminals at the bottom.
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
    terminals: (
      <Field name="Terminals">
        <TerminalPair
          name="X1"
          positive="C"
          negative="E"
          terminals={["B", "C", "E"]}
          onChange={fn()}
        />
      </Field>
    ),
    children: (
      <>
        <Field name="Shape">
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
        </Field>
        <Field name="Voltage">
          <NumberField
            label="Voltage of X1"
            value={5}
            unit="V"
            isUnsaved={false}
            onSet={fn()}
          />
        </Field>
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
/** Too low for its settings: they go, what it reads and where it is connected stay. */
export const Small: Story = { parameters: { height: 128 } }
