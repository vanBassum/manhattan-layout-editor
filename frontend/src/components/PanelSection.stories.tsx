import type { Meta, StoryObj } from "@storybook/react-vite"
import { Plus, TriangleAlert } from "lucide-react"

import { Field } from "@/components/Field"
import { IconButton } from "@/components/IconButton"
import { NumberField } from "@/components/NumberField"
import { PanelSection } from "@/components/PanelSection"
import { inPanel } from "@/stories/frames"
import { timeHelp } from "@/viewer/simulation/help"

const fields = (
  <>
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
        value={0.03}
        unit="s"
        isUnsaved={false}
        onSet={() => {}}
      />
    </Field>
  </>
)

/** A part of a side panel that can be closed. The browser remembers per id whether it is open. */
const meta: Meta<typeof PanelSection> = {
  title: "Layout/PanelSection",
  component: PanelSection,
  decorators: [inPanel],
  args: { title: "Simulation time", children: fields },
}
export default meta

type Story = StoryObj<typeof PanelSection>

export const Open: Story = { args: { id: "story.open" } }

/** Closed, it says in a few words what it is set to. */
export const Collapsed: Story = {
  args: { id: "story.collapsed", isOpenAtFirst: false, summary: "0 – 30 ms" },
}

export const WithHelp: Story = { args: { id: "story.help", help: timeHelp } }

/** The badge is always there: a count, or a warning. */
export const WithAWarning: Story = {
  args: {
    id: "story.warning",
    title: "Component limits",
    isOpenAtFirst: false,
    summary: "4 parts",
    badge: (
      <span className="flex items-center gap-1 text-xs font-normal text-warning">
        <TriangleAlert aria-hidden className="size-3.5" />2 exceeded
      </span>
    ),
    children: (
      <p className="pb-2 text-muted-foreground">Q1: 1.2 W of 0.625 W</p>
    ),
  },
}

export const WithAnAction: Story = {
  args: {
    id: "story.action",
    title: "Signals",
    action: (
      <IconButton label="Add a signal" size="icon-xs">
        <Plus />
      </IconButton>
    ),
    children: <p className="pb-2 text-muted-foreground">Sine · 1 kHz on V1</p>,
  },
}

/** With nothing in it, it cannot be opened. */
export const Empty: Story = {
  args: {
    id: "story.empty",
    title: "Models",
    children: undefined,
    summary: "None used",
  },
}
