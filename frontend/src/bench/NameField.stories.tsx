import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn, userEvent, within } from "storybook/test"

import { NameField } from "@/bench/NameField"

/** The name at the start of a title bar: click it to type another. */
const meta: Meta<typeof NameField> = {
  title: "Bench/NameField",
  component: NameField,
  decorators: [
    (Story) => (
      <h2 className="p-3 text-sm font-medium">
        <Story /> · DC Source
      </h2>
    ),
  ],
  args: {
    of: "V1 · DC Source",
    name: "V1",
    taken: ["V1", "V2"],
    onRename: fn(),
  },
}
export default meta
type Story = StoryObj<typeof NameField>

export const Default: Story = {}
/** On an older version: it is only a name. */
export const ReadOnly: Story = { args: { onRename: null } }
/** Typed over with the name of something else. */
export const Taken: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button"))
    await userEvent.clear(canvas.getByRole("textbox"))
    await userEvent.type(canvas.getByRole("textbox"), "V2")
  },
}
