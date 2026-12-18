import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import type { Schemas } from "@/api/client"
import { useIsDark } from "@/settings/useIsDark"
import { channelsOfAnAmplifier, inGraph, ShownPanel } from "@/stories/frames"
import {
  HarmonicTable,
  harmonicsPanel,
} from "@/viewer/simulation/transient/spectrum/HarmonicTable"

type CurveSpectrum = Schemas["CurveSpectrum"]

const decibels = (rms: number) => 20 * Math.log10(rms)

/** 1 V RMS at 1 kHz with H2 at −60 dBc and H3 at −40 dBc; the rest is below what can be told, 10 µV. */
function spectrumOf(isSettled: boolean, hasHarmonics: boolean): CurveSpectrum {
  const levels: Record<number, number> = { 2: 0.001, 3: 0.01 }
  return {
    values: [],
    direct: 0,
    reference: { hertz: 1000, rms: 1, isSignal: true },
    harmonics: hasHarmonics
      ? [2, 3, 4, 5, 6, 7, 8, 9, 10].map((number) => ({
          number,
          hertz: 1000 * number,
          rms: levels[number] ?? null,
          decibels: decibels(levels[number] ?? 1e-5),
        }))
      : [],
    distortion: hasHarmonics
      ? { percent: 100 * Math.hypot(0.001, 0.01), isBelowLimit: false }
      : null,
    limit: 1e-5,
    isSettled,
    peaks: [],
    warnings: [],
  }
}

interface Args {
  isSettled: boolean
  hasHarmonics: boolean
  trace: string
}

function Panel({ isSettled, hasHarmonics, trace }: Args) {
  const isDark = useIsDark()
  const [reading, setReading] = useState("OUT")
  const panel = harmonicsPanel(
    <HarmonicTable
      channels={channelsOfAnAmplifier}
      reading={reading}
      spectrumOf={() => spectrumOf(isSettled, hasHarmonics)}
      unitOf={() => "V"}
      trace={trace || null}
      isDark={isDark}
      isMeasurable
      onReading={setReading}
    />
  )
  return <ShownPanel panel={panel} storageKey="story.harmonics" />
}

/** The fundamental and H2 to H10 below each other, with the THD. Grey with < is below what can be told. */
const meta: Meta<Args> = {
  title: "Simulation/Harmonics",
  decorators: [inGraph],
  render: (args) => <Panel {...args} />,
  args: { isSettled: true, hasHarmonics: true, trace: "" },
}
export default meta

type Story = StoryObj<Args>

export const Default: Story = {}

/** Of one trace of a sweep. */
export const OfATrace: Story = { args: { trace: "R2 = 4.7 kΩ" } }

/** The THD still changes between the two halves of the window: it is amber. */
export const NotSettled: Story = { args: { isSettled: false } }

/** Several signals, or none: there are no harmonics. */
export const NoHarmonics: Story = { args: { hasHarmonics: false } }
