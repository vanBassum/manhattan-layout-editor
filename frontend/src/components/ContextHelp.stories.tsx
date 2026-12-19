import type { Meta, StoryObj } from "@storybook/react-vite"

import { ContextHelp, HelpButton } from "@/components/ContextHelp"
import { Field } from "@/components/Field"
import { HelpHint } from "@/components/HelpHint"
import { NumberField } from "@/components/NumberField"
import { inPanel, measurementsHelp, onCard, timeHelp } from "@/stories/frames"

const meta: Meta = { title: "Layout/ContextHelp" }
export default meta

type Story = StoryObj

/**
 * The help of a section, in one card beside the panel. Point at a field or type in it: its part lights up, in the
 * list and in the figure. Pin the card to keep it open while the settings change.
 */
export const OfASection: Story = {
  decorators: [inPanel],
  render: () => (
    <ContextHelp help={timeHelp}>
      <div className="flex items-center justify-between pb-1 font-semibold">
        Time <HelpButton />
      </div>
      <Field name="Start">
        <NumberField
          label="Start"
          value={0}
          unit="s"
          isUnsaved={false}
          onSet={() => {}}
        />
      </Field>
      <Field name="Stop">
        <NumberField
          label="Stop"
          value={0.003}
          unit="s"
          isUnsaved={false}
          onSet={() => {}}
        />
      </Field>
    </ContextHelp>
  ),
}

/** One thing in a bar or a window over the graph: the same card, without parts. */
export const OfOneThing: Story = {
  decorators: [onCard],
  render: () => (
    <span className="flex items-center gap-1">
      Measurements <HelpHint {...measurementsHelp} />
    </span>
  ),
}
