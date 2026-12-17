import { useCallback, useMemo, useRef, useState, type ReactNode } from "react"

import { ChartPanel } from "@/chart/ChartPanel"
import { nearestIndex, type Range } from "@/chart/range"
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
import { PickedAbout } from "@/viewer/simulation/PickedAbout"
import { noHidden } from "@/viewer/simulation/sweep/hiddenTraces"
import { titleOf } from "@/viewer/simulation/sweep/sweep"
import { SweepChannels } from "@/viewer/simulation/sweep/SweepChannels"
import { TracesList } from "@/viewer/simulation/sweep/TracesList"
import {
  chartOf,
  describeMoment,
  notesOf,
  sizesOf,
} from "@/viewer/simulation/transient/transientCurves"
import type { Moment } from "@/viewer/simulation/transient/useFilm"
import type { TransientResult } from "@/viewer/simulation/transient/transient"
import type { TransientState } from "@/viewer/simulation/transient/useTransientState"
import type { Project } from "@/viewer/useProject"

interface Props {
  project: Project
  state: TransientState
  /** What went wrong. */
  errors: string[]
  /** The moment that is looked at. */
  moment: Moment | null
  onPick: (moment: Moment | null) => void
  onShowInSchematic: () => void
  /** Buttons before the others in the toolbar. */
  lead: ReactNode
}

export const looksKeyOf = (projectId: string) => `transient.looks.${projectId}`

/** The channels over the time. How those look is remembered by the browser. */
export function TransientChart({
  project,
  state,
  errors,
  moment,
  onPick,
  onShowInSchematic,
  lead,
}: Props) {
  const { id, history, undo, redo } = project
  const { channels, setup, run, detail, standing, problems } = state
  // An old one is only there to look at.
  const result = detail.detailed ?? run.result
  const limits = run.result?.limits
  const isDark = useIsDark()
  const { looks, changeLook, keepHues } = useLooks(
    looksKeyOf(id),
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
        limits,
      }),
    [channels, shownText, hiddenTraces, limits]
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
  // Only to know it when somebody picks a moment, so nothing has to be drawn for it.
  const sight = useRef<Range>([-Infinity, Infinity])
  const times = moment && result?.curves[moment.trace]?.seconds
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
      onSight={(range) => {
        sight.current = range
        detail.look(range, isShown)
      }}
      picked={
        moment &&
        result &&
        times && {
          point: {
            curve: moment.curve,
            index: nearestIndex(times, moment.seconds, false),
          },
          about: (
            <PickedAbout
              text={describeMoment(result, moment.seconds, moment.trace)}
              onShowInSchematic={onShowInSchematic}
              onLetGo={() => onPick(null)}
            />
          ),
        }
      }
      onPick={({ curve: id, index }, { row }) => {
        const trace =
          result?.traces && row !== null
            ? result.traces.values.findIndex(
                (value) => rowOf(value, result.traces!.unit) === row
              )
            : 0
        if (result) {
          onPick({
            curve: id,
            seconds: result.curves[trace].seconds[index],
            trace,
            sight: sight.current,
          })
        }
      }}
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
