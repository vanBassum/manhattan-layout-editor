import type { Meta, StoryObj } from "@storybook/react-vite"
import { Plus } from "lucide-react"

import { ContextHelp } from "@/components/ContextHelp"
import { Field } from "@/components/Field"
import { IconButton } from "@/components/IconButton"
import { NumberField } from "@/components/NumberField"
import { inPanel } from "@/stories/frames"
import { timeHelp } from "@/viewer/simulation/help"

const meta: Meta<typeof Field> = {
  title: "Form controls/Field",
  component: Field,
  decorators: [inPanel],
  args: { name: "Stop" },
}
export default meta

type Story = StoryObj<typeof Field>

const stop = (
  <NumberField
    label="Stop"
    value={0.03}
    unit="s"
    isUnsaved={false}
    onSet={() => {}}
  />
)

export const WithASetting: Story = { args: { children: stop } }

/** At the end there is room for one small button, where other fields have their help. */
export const WithAnAction: Story = {
  args: {
    name: "Signals",
    children: <span className="text-muted-foreground">Sine · 1 kHz</span>,
    action: (
      <IconButton label="Add a signal" size="icon-xs">
        <Plus />
      </IconButton>
    ),
  },
}

/** Facts to read, below each other: the numbers line up on the right. */
export const Facts: Story = {
  render: () => (
    <>
      <Field name="Points" isRight>
        1,201
      </Field>
      <Field name="Took" isRight>
        2.3 s
      </Field>
      <Field name="Simulator" isRight>
        ngspice 45
      </Field>
    </>
  ),
}

/** In a section with help, a field whose name is a part of it gets a faint i, and lights that part up. */
export const WithHelp: Story = {
  render: () => (
    <ContextHelp help={timeHelp}>
      <Field name="Start">
        <NumberField
          label="Start"
          value={0}
          unit="s"
          isUnsaved={false}
          onSet={() => {}}
        />
      </Field>
      <Field name="Stop">{stop}</Field>
      <Field name="Max step">
        <NumberField
          label="Max step"
          value={null}
          placeholder="Auto · 10 µs"
          unit="s"
          isUnsaved={false}
          onSet={() => {}}
        />
      </Field>
    </ContextHelp>
  ),
}
