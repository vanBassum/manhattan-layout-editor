import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import { useIsDark } from "@/settings/useIsDark"
import { channelsOfAnAmplifier, inGraph, ShownPanel } from "@/stories/frames"
import { measurementsHelp } from "@/viewer/simulation/help"
import { measurementKinds } from "@/viewer/simulation/transient/measurements"
import {
  Measurements,
  measurementsPanel,
} from "@/viewer/simulation/transient/MeasurementList"

type Kind = keyof typeof measurementKinds

/** Of a sine of 1 V RMS at 1 kHz in, and ten times that out with a little clipping. */
const values: Record<string, Partial<Record<Kind, string>>> = {
  VIN: { peakToPeak: "2.83 V", rms: "1.00 V", hertz: "1.00 kHz" },
  OUT: {
    peakToPeak: "27.6 V",
    rms: "9.71 V",
    hertz: "1.00 kHz",
    overshoot: "–",
  },
}

interface Args {
  isMeasurable: boolean
  isProminent: boolean
  isWarned: boolean
}

function Panel({ isMeasurable, isProminent, isWarned }: Args) {
  const isDark = useIsDark()
  const [chosen, setChosen] = useState<{ reading: string; kind: Kind }[]>([
    { reading: "VIN", kind: "peakToPeak" },
    { reading: "VIN", kind: "rms" },
    { reading: "OUT", kind: "peakToPeak" },
    { reading: "OUT", kind: "rms" },
    { reading: "OUT", kind: "hertz" },
  ])
  const panel = measurementsPanel(
    <Measurements
      kinds={measurementKinds}
      help={measurementsHelp}
      chosen={chosen}
      channels={channelsOfAnAmplifier}
      describe={(kind, reading) => {
        const text = values[reading][kind] ?? "–"
        return {
          name: measurementKinds[kind].name,
          text,
          precise: text,
          isWarned: isWarned && reading === "OUT" && kind === "peakToPeak",
        }
      }}
      isDark={isDark}
      isProminent={isProminent}
      isMeasurable={isMeasurable}
      onChange={setChosen}
    />
  )
  return <ShownPanel panel={panel} storageKey="story.measurements" />
}

/** What is measured of the curves, a list per channel, in a window over the graph. + adds one; hover one to remove it. */
const meta: Meta<Args> = {
  title: "Simulation/Measurements",
  decorators: [inGraph],
  render: (args) => <Panel {...args} />,
  args: { isMeasurable: true, isProminent: false, isWarned: false },
}
export default meta

type Story = StoryObj<Args>

export const Default: Story = {}

/** Larger where they are what a graph is looked at for. */
export const Prominent: Story = { args: { isProminent: true } }

/** A value that cannot be trusted, such as of a curve that clips. */
export const WithAWarning: Story = { args: { isWarned: true } }

/** Before there are curves there is nothing in the window. */
export const NotMeasuredYet: Story = { args: { isMeasurable: false } }
