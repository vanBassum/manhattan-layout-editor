import { X } from "lucide-react"
import { useCallback, useMemo, useState, type ReactNode } from "react"

import { ChartPanel, type Standing } from "@/chart/ChartPanel"
import { IconButton } from "@/components/IconButton"
import { Button } from "@/components/ui/button"
import { useIsDark } from "@/settings/useIsDark"
import { useStored } from "@/settings/useStored"
import { ErrorBar } from "@/viewer/ErrorBar"
import { VersionMessages } from "@/viewer/ProjectLayout"
import {
  rowOf,
  type ShownChannel,
} from "@/viewer/simulation/channels/channelChart"
import { useLooks } from "@/viewer/simulation/channels/looks"
import { SweepChannels } from "@/viewer/simulation/sweep/SweepChannels"
import {
  chartOf,
  describePoint,
  sizesOf,
  traceOf,
} from "@/viewer/simulation/sweep/curves"
import { HistoryTools } from "@/viewer/simulation/HistoryTools"
import { noHidden } from "@/viewer/simulation/sweep/hiddenTraces"
import type { PickedPoint } from "@/viewer/simulation/sweep/miniCurves"
import {
  titleOf,
  type SweepChannel,
  type SweepResult,
  type SweepSetup,
} from "@/viewer/simulation/sweep/sweep"
import { TracesList } from "@/viewer/simulation/sweep/TracesList"
import type { Project } from "@/viewer/useProject"

interface Props {
  project: Project
  channels: SweepChannel[]
  readings: SweepSetup["readings"]
  result: SweepResult | null
  /** Whether the result is of something else than what is set now. */
  standing: Standing
  isRunning: boolean
  /** What went wrong. */
  errors: string[]
  onChannels: ((channels: SweepChannel[]) => void) | null
  /** The point that is looked at, and the curve it was picked on. */
  picked: (PickedPoint & { curve: string }) | null
  onPick: (point: (PickedPoint & { curve: string }) | null) => void
  onShowInSchematic: () => void
  /** Buttons before the others in the toolbar. */
  lead: ReactNode
}

/** The curves of a sweep, with its traces and channels. How those look is remembered by the browser. */
export function SweepChart({
  project,
  channels,
  readings,
  result,
  standing,
  isRunning,
  errors,
  onChannels,
  picked,
  onPick,
  onShowInSchematic,
  lead,
}: Props) {
  const { id, history, undo, redo } = project
  const isDark = useIsDark()
  const { looks, changeLook, keepHues } = useLooks(
    `sweep.looks.${id}`,
    channels.map(({ reading }) => reading)
  )
  const [hidden, changeHidden] = useStored(`sweep.hiddenTraces.${id}`, noHidden)
  const parameter = result?.traces?.name ?? ""
  const [pointedAt, setPointedAt] = useState<number | null>(null)
  const hiddenTraces = useMemo(
    () => new Set(hidden.of === parameter ? hidden.values : []),
    [hidden, parameter]
  )

  const shown = channels.map((channel, k): ShownChannel => ({
    key: channel.reading,
    title: titleOf(channel),
    unit: readings.find(({ name }) => name === channel.reading)?.unit,
    look: looks[k],
  }))
  // New objects come with every render; only what is in them counts.
  const shownText = JSON.stringify(shown)
  const dataFor = useCallback(
    (isDark: boolean) =>
      chartOf({
        result: result!,
        channels,
        shown: JSON.parse(shownText) as ShownChannel[],
        hiddenTraces,
        isDark,
      }),
    [result, channels, shownText, hiddenTraces]
  )

  return (
    <ChartPanel
      storageKey={`sweep.chart.${id}`}
      label="Parameter sweep"
      title={`${history?.project ?? ""} - parameter sweep`}
      dataFor={result && dataFor}
      standing={standing}
      placeholder={isRunning ? "Measuring" : "Run the sweep to see its curves."}
      messages={
        <>
          <VersionMessages project={project} />
          {errors.map((message) => (
            <ErrorBar key={message} message={message} />
          ))}
        </>
      }
      pointedAt={
        pointedAt === null || !result?.traces
          ? null
          : rowOf(pointedAt, result.traces.unit)
      }
      viewMenu={
        result?.traces && (
          <TracesList
            name={result.traces.name}
            unit={result.traces.unit}
            values={result.traces.values}
            hues={looks.filter((look) => !look.isHidden).map(({ hue }) => hue)}
            hidden={hiddenTraces}
            isDark={isDark}
            onHide={(next) =>
              changeHidden(() => ({ of: parameter, values: next }))
            }
            onPoint={setPointedAt}
          />
        )
      }
      picked={
        picked &&
        result && {
          point: { curve: picked.curve, index: picked.x },
          about: (
            <>
              <span className="tabular-nums">
                {describePoint(result, picked)}
              </span>
              <Button size="sm" variant="outline" onClick={onShowInSchematic}>
                Show in schematic
              </Button>
              <IconButton
                label="Let go of this point"
                size="icon-xs"
                className="text-muted-foreground"
                onClick={() => onPick(null)}
              >
                <X />
              </IconButton>
            </>
          ),
        }
      }
      onPick={({ curve: id, index }, curve) =>
        result && onPick({ curve: id, x: index, trace: traceOf(result, curve) })
      }
      lead={lead}
      undo={undo.take}
      redo={redo.take}
      tools={<HistoryTools undo={undo} redo={redo} />}
    >
      <SweepChannels
        channels={channels}
        shown={shown}
        readings={readings}
        sizes={sizesOf(result, channels)}
        isDark={isDark}
        onChange={
          onChannels &&
          ((next) => {
            keepHues(next.map(({ reading }) => reading))
            onChannels(next)
          })
        }
        onLook={changeLook}
      />
    </ChartPanel>
  )
}
