import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import { RangeInput, type Range } from "@/components/RangeInput"
import { inPanel } from "@/stories/frames"

interface Args {
  label: string
  unit: string
  start: Range
  isReadOnly: boolean
}

function Stateful({ label, unit, start, isReadOnly }: Args) {
  const [range, setRange] = useState(start)
  return (
    <div className="space-y-2">
      <RangeInput
        label={label}
        value={range}
        unit={unit}
        isUnsaved={false}
        onChange={isReadOnly ? null : setRange}
      />
      <p className="text-xs text-muted-foreground">{JSON.stringify(range)}</p>
    </div>
  )
}

/** From and To, and then the step between two values, or how many values there are with both ends. */
const meta: Meta<Args> = {
  title: "Form controls/RangeInput",
  render: (args) => <Stateful key={JSON.stringify(args.start)} {...args} />,
  decorators: [inPanel],
  args: {
    label: "Swept",
    unit: "V",
    start: { from: 0, to: 12, step: 0.5 },
    isReadOnly: false,
  },
}
export default meta

type Story = StoryObj<Args>

/** 0 to 12 V in steps of 0.5 V: 25 values. */
export const Step: Story = {}

/** 0 to 100 °C in 3 points: 0, 50 and 100. */
export const Points: Story = {
  args: {
    label: "Traces",
    unit: "°C",
    start: { from: 0, to: 100, step: 25, points: 3 },
  },
}

/** 1 µA to 1 mA in 7 points, each the same factor apart: 1, 3.16, 10 µA and so on. */
export const Logarithmic: Story = {
  args: {
    unit: "A",
    start: {
      from: 0.000001,
      to: 0.001,
      step: 0.000001,
      points: 7,
      isLogarithmic: true,
    },
  },
}

/** The values themselves: -40, 25 and 125 °C. */
export const List: Story = {
  args: {
    label: "Traces",
    unit: "°C",
    start: { from: 0, to: 100, step: 25, values: [-40, 25, 125] },
  },
}

export const ReadOnly: Story = { args: { isReadOnly: true } }
