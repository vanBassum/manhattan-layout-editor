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
  const { channels, setup, run, standing, problems } = state
  const { result } = run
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
          {errors.map((message) => (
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
