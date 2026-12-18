import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import { useIsDark } from "@/settings/useIsDark"
import { inGraph, ShownPanel } from "@/stories/frames"
import {
  failedTraces,
  legendOf,
  TracesList,
} from "@/viewer/simulation/sweep/TracesList"

/** Five values of R2, each a trace in its own hue. */
const values = [1000, 2200, 4700, 10000, 22000]

interface Args {
  hasFailed: boolean
}

function Legend({ hasFailed }: Args) {
  const isDark = useIsDark()
  const [hidden, setHidden] = useState<number[]>([4700])
  const [pointed, setPointed] = useState<number | null>(null)
  const panel = legendOf(
    <TracesList
      name="R2"
      unit="Ω"
      values={values}
      hues={values.map((_, k) => k)}
      hidden={new Set(hidden)}
      failed={
        hasFailed
          ? failedTraces(
              [{ trace: 4, reason: "The simulator found no operating point." }],
              values
            )
          : undefined
      }
      isDark={isDark}
      onHide={setHidden}
      onPoint={setPointed}
    />
  )[0]
  return (
    <>
      <ShownPanel panel={panel} storageKey="story.legend" />
      <p className="absolute right-3 bottom-2 text-xs text-muted-foreground">
        Pointed at: {pointed ?? "none"}
      </p>
    </>
  )
}

/** The traces of a sweep, to show and hide. 4.7 kΩ is hidden here. */
const meta: Meta<Args> = {
  title: "Simulation/Legend",
  decorators: [inGraph],
  render: (args) => <Legend {...args} />,
  args: { hasFailed: false },
}
export default meta

type Story = StoryObj<Args>

export const Default: Story = {}

/** A trace without an answer is grey, with the reason on hover. */
export const WithAFailedTrace: Story = { args: { hasFailed: true } }
