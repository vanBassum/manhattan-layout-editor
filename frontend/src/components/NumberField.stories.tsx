import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import { NumberField } from "@/components/NumberField"
import { inPanel } from "@/stories/frames"

interface Args {
  label: string
  unit: string
  start: number | null
  placeholder: string
  isReadOnly: boolean
}

function Stateful({ label, unit, start, placeholder, isReadOnly }: Args) {
  const [value, setValue] = useState(start)
  return (
    <NumberField
      label={label}
      value={value}
      unit={unit}
      placeholder={placeholder}
      isUnsaved={false}
      accepts={(next) => next > 0}
      onSet={isReadOnly ? null : setValue}
      onClear={placeholder ? () => setValue(null) : undefined}
    />
  )
}

/** The unit carries the prefix: 1 with kHz, 500 with mV. Type 20k, 20 kHz or 500 mV: all of them count. */
const meta: Meta<Args> = {
  title: "Form controls/NumberField",
  render: (args) => <Stateful key={`${args.unit}${args.start}`} {...args} />,
  decorators: [inPanel],
  args: {
    label: "Frequency",
    unit: "Hz",
    start: 1000,
    placeholder: "",
    isReadOnly: false,
  },
}
export default meta

type Story = StoryObj<Args>

export const Kilohertz: Story = {}

export const Millivolts: Story = {
  args: { label: "Amplitude", unit: "V", start: 0.5 },
}

/** Vpk only where the simulator takes a peak, as with the sine of a signal. */
export const PeakVolts: Story = {
  args: { label: "Amplitude", unit: "Vpk", start: 1 },
}

export const Nanoseconds: Story = {
  args: { label: "Rise", unit: "s", start: 2e-7 },
}

export const ChosenByItself: Story = {
  args: {
    label: "Max step",
    unit: "s",
    start: null,
    placeholder: "Auto · 10 µs",
  },
}

export const ReadOnly: Story = { args: { isReadOnly: true } }
