import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { expect } from "storybook/test"

import {
  completeName,
  completeWhole,
  type Suggestion,
} from "@/components/completion"
import { SmartInput } from "@/components/SmartInput"
import { inPanel } from "@/stories/frames"

interface Args {
  label: string
  start: string
  placeholder: string
  /** When it is one of these names and no formula. */
  terminals: Suggestion[] | undefined
  problem: string | null
  result: string | null
  isUnsaved: boolean
  isReadOnly: boolean
}

const names: Suggestion[] = [
  { text: "VCE.Voltage", group: "VCE", name: "Voltage", detail: "5 V" },
  { text: "VCE.Current", group: "VCE", name: "Current", detail: "1.62 mA" },
  { text: "IB.Current", group: "IB", name: "Current", detail: "10 µA" },
  { text: "S1.Value", group: "S1", name: "Value", detail: "0 A" },
]

/** Keeps what was set, as the app does with a design. */
function Stateful({
  start,
  terminals,
  problem,
  result,
  isReadOnly,
  ...args
}: Args) {
  const [value, setValue] = useState(start)
  return (
    <SmartInput
      {...args}
      value={value}
      complete={(text, caret) =>
        terminals
          ? completeWhole(text, value, terminals)
          : completeName(text, caret, names)
      }
      problemOf={() => problem}
      resultOf={(text) => (text === "" ? null : result)}
      onSet={isReadOnly ? null : setValue}
    />
  )
}

/** For formulas, numbers and names. Type "v" for the names that fit; Tab takes the one in grey. */
const meta: Meta<Args> = {
  title: "Form controls/SmartInput",
  render: (args) => <Stateful key={args.start} {...args} />,
  decorators: [inPanel],
  args: {
    label: "Current",
    start: "S1.Value / 10",
    placeholder: "",
    terminals: undefined,
    problem: null,
    result: "= 3.16 µA",
    isUnsaved: false,
    isReadOnly: false,
  },
}
export default meta
type Story = StoryObj<Args>

/** Pointing at it says what it gives. */
export const Formula: Story = {}

export const Empty: Story = {
  args: { start: "", placeholder: "Such as VCE.Current / IB.Current" },
}

/** While typing: the rest in grey, and below it what fits. */
export const Suggesting: Story = {
  args: { start: "" },
  play: async ({ canvas, userEvent }) => {
    const field = canvas.getByRole("combobox")
    await userEvent.type(field, "2 * v")
    await expect(field).toHaveAttribute("aria-expanded", "true")
  },
}

/** A terminal: the arrow down shows them all. */
export const Terminal: Story = {
  args: {
    label: "+ Terminal",
    start: "C",
    terminals: [
      { text: "B" },
      { text: "C" },
      { text: "E", detail: "Swaps + and −" },
    ],
    result: null,
  },
  play: async ({ canvas, userEvent }) => {
    const field = canvas.getByRole("combobox")
    await userEvent.type(field, "{ArrowDown}")
    await expect(field).toHaveAttribute("aria-expanded", "true")
  },
}

/** Underlined in red; pointing at it says why. */
export const Invalid: Story = {
  args: {
    start: "IC.Current / 10",
    problem: 'There is no setting "IC.Current".',
  },
}

export const Unsaved: Story = { args: { result: null, isUnsaved: true } }

/** On an older version nothing can be changed. */
export const ReadOnly: Story = { args: { isReadOnly: true } }
