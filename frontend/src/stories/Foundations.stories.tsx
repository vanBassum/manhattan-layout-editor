import type { Meta, StoryObj } from "@storybook/react-vite"
import { cn } from "cn"
import type { ReactNode } from "react"

/**
 * The tokens of index.css, drawn with themselves: a swatch is var(--name), so it shows what the theme has now. Switch
 * the theme in the toolbar to see the other side.
 */
const meta: Meta = {
  title: "Foundations",
  parameters: { layout: "padded" },
}
export default meta

type Story = StoryObj

const Swatch = ({ name, note }: { name: string; note?: string }) => (
  <div className="flex items-center gap-3">
    <span
      className="size-10 shrink-0 rounded-md border"
      style={{ background: `var(--${name})` }}
    />
    <div>
      <code className="text-ui font-medium">--{name}</code>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  </div>
)

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-3">
    <h2 className="text-sm font-semibold">{title}</h2>
    <div className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3">
      {children}
    </div>
  </section>
)

export const Colors: Story = {
  render: () => (
    <div className="space-y-6">
      <Group title="Surfaces">
        <Swatch name="background" note="Behind the panels" />
        <Swatch name="card" note="Panels, toolbars, cards" />
        <Swatch name="popover" note="Menus and help cards" />
        <Swatch name="muted" note="Quiet areas, figures, the bench" />
        <Swatch name="title-bar" note="Title bar of a card on the bench" />
        <Swatch name="field" note="Field in a card on the bench" />
        <Swatch name="canvas" note="The drawing and the graph" />
      </Group>
      <Group title="Text and lines">
        <Swatch name="foreground" />
        <Swatch name="muted-foreground" note="Names of fields, notes" />
        <Swatch name="border" />
        <Swatch name="input" note="The edge of a field" />
      </Group>
      <Group title="Accent">
        <Swatch name="primary" note="Run, chosen, focus" />
        <Swatch name="accent" note="A pressed toolbar button" />
        <Swatch name="accent-foreground" />
        <Swatch name="selection" note="What is selected in a drawing" />
      </Group>
    </div>
  ),
}

/** How a status and a notice look, in the order of how much they matter. */
export const StatusColors: Story = {
  render: () => (
    <div className="space-y-6">
      <Group title="Status">
        <Swatch name="good" note="Valid" />
        <Swatch name="warning" note="Uncertain, a part over its limits" />
        <Swatch name="destructive" note="Failed, settings that cannot be" />
        <Swatch name="muted-foreground" note="Not run yet, a note" />
      </Group>
      <Group title="Soft backgrounds and lines">
        <Swatch name="good-soft" />
        <Swatch name="destructive-soft" />
        <Swatch name="warning-line" note="Where a part gets too much" />
      </Group>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">In a graph</h2>
        <div className="limit-area h-12 w-72 rounded-md border" />
      </section>
    </div>
  ),
}

const sizes: [className: string, use: string][] = [
  ["text-sm", "Titles of dialogs and cards"],
  ["text-ui", "Panels, toolbars, menus: most of the app"],
  ["text-xs", "Channel cards, labels above dialog fields"],
  ["text-2xs", "Names under toolbar buttons"],
  ["text-3xs", "The smallest marks in a figure"],
]

export const Typography: Story = {
  render: () => (
    <div className="space-y-4">
      {sizes.map(([className, use]) => (
        <div key={className} className="flex items-baseline gap-6">
          <code className="w-24 shrink-0 text-xs text-muted-foreground">
            {className}
          </code>
          <p className={className}>
            The gain is 20 dB at 1 kHz.{" "}
            <span className="font-semibold">Valid</span>{" "}
            <span className="tabular-nums">−3.01 dB</span>
          </p>
          <p className="text-xs text-muted-foreground">{use}</p>
        </div>
      ))}
      <p className="text-ui text-muted-foreground">
        One font, Inter. Numbers that are compared below each other are{" "}
        <code>tabular-nums</code>.
      </p>
    </div>
  ),
}

const spaces: [className: string, use: string][] = [
  ["w-1", "Between a toolbar button and the next"],
  ["w-2", "Between a field's name and the field"],
  ["w-3", "Inside a panel and a dialog"],
  ["w-label", "The names in front of the fields of a panel"],
]

const radii = ["rounded-sm", "rounded-md", "rounded-lg", "rounded-xl"]

export const Spacing: Story = {
  render: () => (
    <div className="space-y-6">
      <section className="space-y-2">
        {spaces.map(([className, use]) => (
          <div key={className} className="flex items-center gap-4">
            <code className="w-20 shrink-0 text-xs text-muted-foreground">
              {className}
            </code>
            <span className={cn("h-4 bg-primary", className)} />
            <span className="text-ui text-muted-foreground">{use}</span>
          </div>
        ))}
      </section>
      <section className="flex gap-4">
        {radii.map((className) => (
          <div key={className} className="space-y-1 text-center">
            <div className={cn("size-14 border-2 border-primary", className)} />
            <code className="text-xs text-muted-foreground">{className}</code>
          </div>
        ))}
      </section>
      <section className="flex items-end gap-3">
        <div className="h-7 w-20 rounded-md border" />
        <div className="h-8 w-20 rounded-md border" />
        <div className="h-12 w-14 rounded-md border" />
        <p className="text-ui text-muted-foreground">
          h-7: a field and a button · h-8: a row of a panel · h-12: a toolbar
          button
        </p>
      </section>
    </div>
  ),
}
