import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import { XAxisCard } from "@/viewer/simulation/sweep/XAxisCard"
import type { SweepChannel } from "@/viewer/simulation/sweep/sweep"

/** The readings of a transistor that a base current is swept through. */
const readings = [
  { group: "transistors", name: "Ic(Q1)", label: "Ic", unit: "A" },
  { group: "transistors", name: "Ib(Q1)", label: "Ib", unit: "A" },
  { group: "transistors", name: "Vce(Q1)", label: "Vce", unit: "V" },
  { group: "transistors", name: "β(Q1)", label: "β", unit: "" },
  { group: "nets", name: "VCC", label: "Voltage", unit: "V" },
] as const

interface Args {
  start: SweepChannel | null
  isOpen: boolean
  isReadOnly: boolean
}

function Stateful({ start, isOpen, isReadOnly }: Args) {
  const [along, setAlong] = useState(start)
  const [open, setOpen] = useState(isOpen)
  return (
    <div className="space-y-2 p-2">
      <XAxisCard
        along={along}
        parameter="I1"
        readings={[...readings]}
        isOpen={open}
        onOpen={() => setOpen(true)}
        onChange={isReadOnly ? null : setAlong}
      />
      <p className="text-xs text-muted-foreground">{JSON.stringify(along)}</p>
    </div>
  )
}

/** What the horizontal axis of a sweep shows: its parameter, or a reading that was measured at every point. */
const meta: Meta<Args> = {
  title: "Simulation/XAxisCard",
  render: (args) => <Stateful key={JSON.stringify(args)} {...args} />,
  args: { start: null, isOpen: true, isReadOnly: false },
}
export default meta

type Story = StoryObj<Args>

/** As it starts: the parameter of the sweep, here the current of I1. */
export const Parameter: Story = {}

/** hFE against the collector current: Ic(Q1) along x. */
export const Reading: Story = {
  args: { start: { reading: "Ic(Q1)", isAbsolute: false } },
}

/** The collector current of a PNP is below 0: without its sign it fits a logarithmic axis. */
export const Absolute: Story = {
  args: { start: { reading: "Ic(Q1)", isAbsolute: true } },
}

/** Q2 is gone from the circuit. */
export const Missing: Story = {
  args: { start: { reading: "Ic(Q2)", isAbsolute: false } },
}

export const Folded: Story = {
  args: { start: { reading: "Ic(Q1)", isAbsolute: false }, isOpen: false },
}

export const ReadOnly: Story = {
  args: { start: { reading: "Ic(Q1)", isAbsolute: false }, isReadOnly: true },
}
