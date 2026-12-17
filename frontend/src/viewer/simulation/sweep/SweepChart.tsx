import { Redo2, Undo2 } from "lucide-react"
import { useCallback, useMemo, useState } from "react"

import { ChartPanel } from "@/chart/ChartPanel"
import { ToolButton } from "@/components/ToolButton"
import { useIsDark } from "@/settings/useIsDark"
import { useStored } from "@/settings/useStored"
import { ErrorBar } from "@/viewer/ErrorBar"
import { VersionMessages } from "@/viewer/ProjectLayout"
import { ChannelsPanel } from "@/viewer/simulation/sweep/ChannelsPanel"
import { chartOf, rowOf, sizesOf } from "@/viewer/simulation/sweep/curves"
import { useLooks } from "@/viewer/simulation/sweep/looks"
import type {
  SweepChannel,
  SweepResult,
  SweepSetup,
} from "@/viewer/simulation/sweep/sweep"
import { TracesList } from "@/viewer/simulation/sweep/TracesList"
import type { Project } from "@/viewer/useProject"

interface Props {
  project: Project
  channels: SweepChannel[]
  readings: SweepSetup["readings"]
  result: SweepResult | null
  /** Whether the result is of something else than what is set now. */
  isOld: boolean
  isRunning: boolean
  /** What went wrong. */
  errors: string[]
  onChannels: ((channels: SweepChannel[]) => void) | null
}

const noHidden: number[] = []

/** The curves of a sweep, with its traces and channels. How those look is remembered by the browser. */
export function SweepChart({
  project,
  channels,
  readings,
  result,
  isOld,
  isRunning,
  errors,
  onChannels,
}: Props) {
  const { id, history, undo, redo } = project
  const isDark = useIsDark()
  const { looks, changeLook, keepHues } = useLooks(id, channels)
  const [hidden, changeHidden] = useStored(`sweep.hidden.${id}`, noHidden)
  const [first, setFirst] = useState<string | null>(null)
  const [pointedAt, setPointedAt] = useState<number | null>(null)
  const hiddenTraces = useMemo(() => new Set(hidden), [hidden])

  // New objects come with every render; only what is in them counts.
  const looksText = JSON.stringify(looks)
  const dataFor = useCallback(
    (isDark: boolean) =>
      chartOf({
        result: result!,
        channels,
        looks: JSON.parse(looksText) as typeof looks,
        hiddenTraces,
        first,
        isDark,
      }),
    [result, channels, looksText, hiddenTraces, first]
  )

  return (
    <ChartPanel
      storageKey={`sweep.chart.${id}`}
      label="Parameter sweep"
      title={`${history?.project ?? ""} - parameter sweep`}
      dataFor={result && dataFor}
      isOld={isOld}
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
            onHide={(next) => changeHidden(() => next)}
            onPoint={setPointedAt}
          />
        )
      }
      undo={undo.take}
      redo={redo.take}
      tools={
        <>
          <ToolButton
            name="Undo"
            title={undo.summary && `Undo: ${undo.summary}`}
            disabled={!undo.take}
            onClick={undo.take}
          >
            <Undo2 />
          </ToolButton>
          <ToolButton
            name="Redo"
            title={redo.summary && `Redo: ${redo.summary}`}
            disabled={!redo.take}
            onClick={redo.take}
          >
            <Redo2 />
          </ToolButton>
        </>
      }
    >
      <ChannelsPanel
        channels={channels}
        looks={looks}
        readings={readings}
        sizes={sizesOf(result, channels)}
        first={first}
        isDark={isDark}
        onChange={
          onChannels &&
          ((next) => {
            keepHues(next)
            onChannels(next)
          })
        }
        onLook={changeLook}
        onFirst={(reading) =>
          setFirst((current) => (current === reading ? null : reading))
        }
      />
    </ChartPanel>
  )
}
