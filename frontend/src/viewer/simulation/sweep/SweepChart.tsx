import type { GraphFrame } from "@/viewer/simulation/analysisView"
import { exportProblem } from "@/viewer/simulation/status"
import { useCallback, useMemo, useState, type ReactNode } from "react"

import { ChartPanel, type Standing } from "@/chart/ChartPanel"
import { useIsDark } from "@/settings/useIsDark"
import { useStored } from "@/settings/useStored"
import { VersionMessages } from "@/viewer/ProjectLayout"
import {
  rowOf,
  type ShownChannel,
} from "@/viewer/simulation/channels/channelChart"
import { useLooks } from "@/viewer/simulation/channels/looks"
import { SweepChannels } from "@/viewer/simulation/sweep/SweepChannels"
import { XAxisCard } from "@/viewer/simulation/sweep/XAxisCard"
import {
  chartOf,
  describePoint,
  traceOf,
} from "@/viewer/simulation/sweep/curves"
import { PickedAbout } from "@/viewer/simulation/PickedAbout"
import { noHidden } from "@/viewer/simulation/sweep/hiddenTraces"
import type { PickedPoint } from "@/viewer/simulation/sweep/miniCurves"
import {
  titleOf,
  type SweepChannel,
  type SweepResult,
  type SweepSetup,
} from "@/viewer/simulation/sweep/sweep"
import { legendOf, TracesList } from "@/viewer/simulation/sweep/TracesList"
import { tracesWithoutPoints } from "@/viewer/simulation/sweep/curves"
import type { Project } from "@/viewer/useProject"

interface Props {
  project: Project
  channels: SweepChannel[]
  /** The reading along x. Null: the parameter of the sweep. */
  along: SweepChannel | null
  /** The name of the parameter of the sweep, such as RV1. */
  parameter: string
  readings: SweepSetup["readings"]
  result: SweepResult | null
  /** Whether the result is of something else than what is set now. */
  standing: Standing
  isRunning: boolean
  /** What went wrong. */
  onChannels: ((channels: SweepChannel[]) => void) | null
  onAlong: ((along: SweepChannel | null) => void) | null
  /** The point that is looked at, and the curve it was picked on. */
  picked: (PickedPoint & { curve: string }) | null
  onPick: (point: (PickedPoint & { curve: string }) | null) => void
  onShowInSchematic: () => void
  /** Buttons before the others in the toolbar. */
  lead: ReactNode
  onNotice: GraphFrame["onNotice"]
}

/** The curves of a sweep, with its traces and channels. How those look is remembered by the browser. */
export function SweepChart({
  project,
  channels,
  along,
  parameter: sweptName,
  readings,
  result,
  standing,
  isRunning,
  onChannels,
  onAlong,
  picked,
  onPick,
  onShowInSchematic,
  lead,
  onNotice,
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
        along,
        shown: JSON.parse(shownText) as ShownChannel[],
        hiddenTraces,
        isDark,
      }),
    [result, channels, along, shownText, hiddenTraces]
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
        </>
      }
      pointedAt={
        pointedAt === null || !result?.traces
          ? null
          : rowOf(pointedAt, result.traces.unit)
      }
      picked={
        picked &&
        result && {
          point: { curve: picked.curve, index: picked.x },
          about: (
            <PickedAbout
              text={describePoint(result, picked)}
              onShowInSchematic={onShowInSchematic}
              onLetGo={() => onPick(null)}
            />
          ),
        }
      }
      onPick={({ curve: id, index }, curve) =>
        result && onPick({ curve: id, x: index, trace: traceOf(result, curve) })
      }
      lead={lead}
      panels={[
        ...legendOf(
          result?.traces && (
            <TracesList
              name={result.traces.name}
              unit={result.traces.unit}
              values={result.traces.values}
              failed={tracesWithoutPoints(result)}
              hues={looks
                .filter((look) => !look.isHidden)
                .map(({ hue }) => hue)}
              hidden={hiddenTraces}
              isDark={isDark}
              onHide={(next) =>
                changeHidden(() => ({ of: parameter, values: next }))
              }
              onPoint={setPointedAt}
            />
          )
        ),
      ]}
      onProblem={exportProblem(onNotice)}
      history={{ undo, redo }}
    >
      <SweepChannels
        channels={channels}
        shown={shown}
        readings={readings}
        isDark={isDark}
        onChange={
          onChannels &&
          ((next) => {
            keepHues(next.map(({ reading }) => reading))
            onChannels(next)
          })
        }
        onLook={changeLook}
        lead={(isOpen, onOpen) => (
          <XAxisCard
            along={along}
            parameter={sweptName}
            readings={readings}
            isOpen={isOpen}
            onOpen={onOpen}
            onChange={onAlong}
          />
        )}
      />
    </ChartPanel>
  )
}
