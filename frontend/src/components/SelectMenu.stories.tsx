import type { Meta, StoryObj } from "@storybook/react-vite"
import { Grid2x2 } from "lucide-react"
import { useState } from "react"

import { colorOf } from "@/chart/palette"
import { SelectMenu, type SelectOption } from "@/components/SelectMenu"
import { ToolbarButton } from "@/components/Toolbar"
import { inPanel } from "@/stories/frames"

/** Readings of an amplifier, in the groups the channels use. */
const readings: SelectOption<string>[] = [
  { value: "V1", name: "V1", group: "Sources" },
  { value: "Q1", name: "Q1", group: "Transistors" },
  { value: "Q2", name: "Q2", group: "Transistors" },
  { value: "VIN", name: "VIN", group: "Nets" },
  { value: "OUT", name: "OUT", group: "Nets" },
  { value: "VCC", name: "VCC", group: "Nets" },
  { value: "R1", name: "R1", group: "Resistors" },
  { value: "R2", name: "R2", group: "Resistors" },
]

interface Args {
  label: string
  options: SelectOption<string>[]
  start: string | null
  isReadOnly: boolean
}

function Stateful({ label, options, start, isReadOnly }: Args) {
  const [value, setValue] = useState(start)
  return (
    <SelectMenu
      label={label}
      value={value}
      fallback={value ?? "Add a channel"}
      options={options}
      onChange={isReadOnly ? null : setValue}
    />
  )
}

/** Every list of choices: to look through, or to type in to find. */
const meta: Meta<Args> = {
  title: "Form controls/SelectMenu",
  render: (args) => <Stateful {...args} />,
  decorators: [inPanel],
  args: {
    label: "Reading",
    options: readings,
    start: "OUT",
    isReadOnly: false,
  },
}
export default meta

type Story = StoryObj<Args>

export const Groups: Story = {}

/** What cannot be chosen now is grey, with the reason beside it. */
export const WithChoicesThatCannotBe: Story = {
  args: {
    label: "Traces parameter",
    start: "none",
    options: [
      { value: "none", name: "None" },
      { value: "R2", name: "R2", group: "Resistors", why: "On the X-axis" },
      { value: "RV1", name: "RV1", group: "Trimmers" },
      { value: "temperature", name: "Temperature", group: "Bench" },
    ],
  },
}

export const WithIcons: Story = {
  args: {
    label: "Trigger",
    start: "0",
    options: ["VIN", "OUT"].map((title, k) => ({
      value: `${k}`,
      name: `CH${k + 1}`,
      group: title,
      icon: (
        <span
          className="size-2 rounded-full"
          style={{ backgroundColor: colorOf(k, false) }}
        />
      ),
    })),
  },
}

/** Nothing chosen: a list to add something from. */
export const ToAddFrom: Story = { args: { start: null } }

export const ReadOnly: Story = { args: { isReadOnly: true } }

/** Opened from a button of a toolbar, as the grid of a drawing is. */
export const FromAToolbarButton: Story = {
  render: () => (
    <SelectMenu
      label="Grid"
      value="5"
      options={[2, 4, 5, 10].map((n) => ({
        value: `${n}`,
        name: `${n} mm`,
        group: "Solid line every",
      }))}
      onChange={() => {}}
      trigger={<ToolbarButton name="Grid">{<Grid2x2 />}</ToolbarButton>}
    />
  ),
}
