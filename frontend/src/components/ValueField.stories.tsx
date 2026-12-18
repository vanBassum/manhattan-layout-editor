import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { expect } from "storybook/test"

import { parseQuantity } from "@/components/quantity"
import { ValueField } from "@/components/ValueField"
import { inPanel } from "@/stories/frames"

interface Args {
  label: string
  unit: string
  placeholder: string
  isUnsaved: boolean
  isReadOnly: boolean
  canClear: boolean
  start: string
}

/** Keeps what was set, as the app does with a design. */
function Stateful({
  label,
  unit,
  placeholder,
  isUnsaved,
  isReadOnly,
  canClear,
  start,
}: Args) {
  const [value, setValue] = useState(start)
  return (
    <ValueField
      label={label}
      value={value}
      unit={unit}
      placeholder={placeholder}
      isUnsaved={isUnsaved}
      accepts={(text) => parseQuantity(text, unit) !== null}
      onSet={isReadOnly ? null : setValue}
      onClear={canClear ? () => setValue("") : undefined}
    />
  )
}

const meta: Meta<Args> = {
  title: "Form controls/ValueField",
  render: (args) => <Stateful key={args.start} {...args} />,
  decorators: [inPanel],
  args: {
    label: "Position",
    unit: "s",
    placeholder: "",
    isUnsaved: false,
    isReadOnly: false,
    canClear: false,
    start: "200u",
  },
}
export default meta

type Story = StoryObj<Args>

export const Default: Story = {}

/** Empty, the placeholder says what is chosen by itself; with a value, the cross gives that back. */
export const ChosenByItself: Story = {
  args: {
    label: "Level",
    unit: "V",
    start: "",
    placeholder: "Auto · 2.5 V",
    canClear: true,
  },
}

export const WithAValueToClear: Story = {
  args: {
    label: "Level",
    unit: "V",
    start: "1.2",
    placeholder: "Auto · 2.5 V",
    canClear: true,
  },
}

/** Nothing can be changed, such as while an older version is shown. */
export const ReadOnly: Story = { args: { isReadOnly: true } }

/** What cannot be a value is red while it is typed, and Enter does nothing. */
export const Invalid: Story = {
  play: async ({ canvas, userEvent }) => {
    const field = canvas.getByRole("textbox", { name: "Position" })
    await userEvent.clear(field)
    await userEvent.type(field, "two")
    await expect(field).toHaveAttribute("aria-invalid", "true")
  },
}
