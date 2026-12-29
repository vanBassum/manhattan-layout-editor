import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import { Field } from "@/components/Field"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { inPanel } from "@/stories/frames"

/** The segmented control (ToggleGroup, outline), in a field of a panel. */
const meta: Meta = {
  title: "Form controls/Toggles",
  decorators: [inPanel],
}
export default meta

type Story = StoryObj<{ isDisabled: boolean }>

function Segmented({ isDisabled }: { isDisabled: boolean }) {
  const [spacing, setSpacing] = useState("log")
  return (
    <Field name="Spacing">
      <ToggleGroup
        aria-label="Spacing"
        variant="outline"
        className="w-full"
        disabled={isDisabled}
        value={[spacing]}
        onValueChange={([next]) => next && setSpacing(next)}
      >
        <ToggleGroupItem value="log" className="flex-1">
          Logarithmic
        </ToggleGroupItem>
        <ToggleGroupItem value="linear" className="flex-1">
          Linear
        </ToggleGroupItem>
      </ToggleGroup>
    </Field>
  )
}

export const SegmentedControl: Story = {
  args: { isDisabled: false },
  render: (args) => <Segmented {...args} />,
}
