import type { Meta, StoryObj } from "@storybook/react-vite"

import { ContextHelp, HelpButton } from "@/components/ContextHelp"
import { Field } from "@/components/Field"
import { HelpHint } from "@/components/HelpHint"
import { NumberField } from "@/components/NumberField"
import { SelectMenu } from "@/components/SelectMenu"
import { inPanel, onCard } from "@/stories/frames"
import { measurementsHelp, signalsHelp } from "@/viewer/simulation/help"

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
    <ContextHelp help={signalsHelp}>
      <div className="flex items-center justify-between pb-1 font-semibold">
        Signals <HelpButton />
      </div>
      <Field name="Waveform">
        <SelectMenu
          label="Waveform"
          value="sine"
          options={[
            { value: "sine", name: "Sine" },
            { value: "pulse", name: "Pulse" },
            { value: "square", name: "Square" },
          ]}
          onChange={() => {}}
        />
      </Field>
      <Field name="Amplitude">
        <NumberField
          label="Amplitude"
          value={1}
          unit="Vpk"
          isUnsaved={false}
          onSet={() => {}}
        />
      </Field>
      <Field name="Frequency">
        <NumberField
          label="Frequency"
          value={1000}
          unit="Hz"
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
