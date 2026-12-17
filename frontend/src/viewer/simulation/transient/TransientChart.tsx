import { useCallback, useMemo, useState, type ReactNode } from "react"

import { ChartPanel } from "@/chart/ChartPanel"
import { useIsDark } from "@/settings/useIsDark"
import { useStored } from "@/settings/useStored"
import { ErrorBar } from "@/viewer/ErrorBar"
import { VersionMessages } from "@/viewer/ProjectLayout"
import {
  rowOf,
  type ShownChannel,
} from "@/viewer/simulation/channels/channelChart"
import { useLooks } from "@/viewer/simulation/channels/looks"
import { HistoryTools } from "@/viewer/simulation/HistoryTools"
import { NoteList } from "@/viewer/simulation/NoteList"
import { noHidden } from "@/viewer/simulation/sweep/hiddenTraces"
import { titleOf } from "@/viewer/simulation/sweep/sweep"
import { SweepChannels } from "@/viewer/simulation/sweep/SweepChannels"
import { TracesList } from "@/viewer/simulation/sweep/TracesList"
import {
  chartOf,
  notesOf,
  sizesOf,
} from "@/viewer/simulation/transient/transientCurves"
import type { TransientResult } from "@/viewer/simulation/transient/transient"
import type { TransientState } from "@/viewer/simulation/transient/useTransientState"
import type { Project } from "@/viewer/useProject"

interface Props {
  project: Project
  state: TransientState
  /** What went wrong. */
  errors: string[]
  /** Buttons before the others in the toolbar. */
  lead: ReactNode
}

/** The channels over the time. How those look is remembered by the browser. */
export function TransientChart({ project, state, errors, lead }: Props) {
  const { id, history, undo, redo } = project
  const { channels, setup, run, detail, standing, problems } = state
  // An old one is only there to look at.
  const result = detail.detailed ?? run.result
  const isDark = useIsDark()
  const { looks, changeLook, keepHues } = useLooks(
    `transient.looks.${id}`,
    channels.map(({ reading }) => reading)
  )
  const [hidden, changeHidden] = useStored(
    `transient.hiddenTraces.${id}`,
    noHidden
  )
  const [pointedAt, setPointedAt] = useState<number | null>(null)
  const parameter = result?.traces?.name ?? ""
  const hiddenTraces = useMemo(
    () => new Set(hidden.of === parameter ? hidden.values : []),
    [hidden, parameter]
  )

  const readings = setup?.readings ?? []
  const shown = channels.map((channel, k): ShownChannel => ({
    key: channel.reading,
    title: titleOf(channel),
    unit: readings.find(({ name }) => name === channel.reading)?.unit,
    look: looks[k],
  }))
  // New objects come with every render; only what is in them counts.
  const shownText = JSON.stringify(shown)
  const chartFor = useCallback(
    (result: TransientResult, isDark: boolean) =>
      chartOf({
        result,
        channels,
        shown: JSON.parse(shownText) as ShownChannel[],
        hiddenTraces,
        isDark,
      }),
    [channels, shownText, hiddenTraces]
  )
  const dataFor = useCallback(
    (isDark: boolean) => chartFor(result!, isDark),
    [result, chartFor]
  )

  const [isWriting, setIsWriting] = useState(false)
  const [writeError, setWriteError] = useState<string | null>(null)
  async function everything() {
    setIsWriting(true)
    setWriteError(null)
    try {
      return chartFor(await detail.everyStep(), false)
    } catch (problem) {
      setWriteError(`No file was made. ${(problem as Error).message}`)
      return null
    } finally {
      setIsWriting(false)
    }
  }
  const isShown = (trace: number) =>
    !result?.traces || !hiddenTraces.has(result.traces.values[trace])

  return (
    <ChartPanel
      storageKey={`transient.chart.${id}`}
      label="Over time"
      title={`${history?.project ?? ""} - over time`}
      dataFor={result && dataFor}
      standing={standing}
      placeholder={
        run.progress
          ? "Measuring"
          : (problems[0] ?? "Run the measurement to see its curves.")
      }
      messages={
        <>
          <VersionMessages project={project} />
          {[
            ...errors,
            ...(detail.error
              ? [`This part only shows as a summary. ${detail.error.message}`]
              : []),
            ...(writeError ? [writeError] : []),
          ].map((message) => (
            <ErrorBar key={message} message={message} />
          ))}
          {result && standing === "current" && (
            <NoteList notes={notesOf(result)} />
          )}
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
      onSight={(range) => detail.look(range, isShown)}
      busy={
        isWriting
          ? "Getting every step for the file"
          : detail.isFetching
            ? "Getting every step of this part"
            : null
      }
      everything={everything}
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
          state.changeChannels &&
          ((next) => {
            keepHues(next.map(({ reading }) => reading))
            state.changeChannels?.(next)
          })
        }
        onLook={changeLook}
      />
    </ChartPanel>
  )
}
