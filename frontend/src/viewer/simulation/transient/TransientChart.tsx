import { cn } from "cn"
import { Ruler } from "lucide-react"
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react"

import { ChartPanel } from "@/chart/ChartPanel"
import { nearestIndex, type Range } from "@/chart/range"
import { ToolButton } from "@/components/ToolButton"
import { useIsDark } from "@/settings/useIsDark"
import { useStored } from "@/settings/useStored"
import { ErrorBar } from "@/viewer/ErrorBar"
import { VersionMessages } from "@/viewer/ProjectLayout"
import {
  rowOf,
  scaleOf,
  type ShownChannel,
} from "@/viewer/simulation/channels/channelChart"
import { useLooks } from "@/viewer/simulation/channels/looks"
import { measurementsHelp } from "@/viewer/simulation/help"
import { HistoryTools } from "@/viewer/simulation/HistoryTools"
import { NoteList } from "@/viewer/simulation/NoteList"
import { PickedAbout } from "@/viewer/simulation/PickedAbout"
import { noHidden } from "@/viewer/simulation/sweep/hiddenTraces"
import { titleOf } from "@/viewer/simulation/sweep/sweep"
import { SweepChannels } from "@/viewer/simulation/sweep/SweepChannels"
import { TracesList } from "@/viewer/simulation/sweep/TracesList"
import { MeasurementBar } from "@/viewer/simulation/transient/MeasurementBar"
import {
  describeMeasurement,
  measurementKinds,
  usual,
  type ChosenMeasurement,
} from "@/viewer/simulation/transient/measurements"
import { WindowBand } from "@/viewer/simulation/transient/spectrum/WindowBand"
import { ScopeBar } from "@/viewer/simulation/transient/ScopeBar"
import { ScopeMarkers } from "@/viewer/simulation/transient/ScopeMarkers"
import {
  chartOf,
  describeMoment,
  notesOf,
  sizesOf,
} from "@/viewer/simulation/transient/transientCurves"
import type { Moment } from "@/viewer/simulation/transient/useFilm"
import { useScope } from "@/viewer/simulation/transient/useScope"
import {
  curveOf,
  type TransientResult,
} from "@/viewer/simulation/transient/transient"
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

const notChosen: { chosen: ChosenMeasurement[] | null; isHidden: boolean } = {
  chosen: null,
  isHidden: false,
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

  const isShown = (trace: number) =>
    !result?.traces || !hiddenTraces.has(result.traces.values[trace])
  const tracesInSight = (result?.curves ?? []).flatMap((curve, trace) =>
    curve.steps > 0 && isShown(trace) ? [trace] : []
  )
  const scope = useScope({
    projectId: id,
    result: run.result,
    detailed: result,
    channels,
    looks,
    trace: tracesInSight[0] ?? 0,
  })
  const { zero } = scope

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
        zero,
        hiddenTraces,
        isDark,
        limits,
      }),
    [channels, shownText, zero, hiddenTraces, limits]
  )
  const chart = useMemo(
    () => result && chartFor(result, isDark),
    [result, chartFor, isDark]
  )
  const dataFor = useCallback(
    (dark: boolean) => (dark === isDark ? chart! : chartFor(result!, dark)),
    [result, chart, chartFor, isDark]
  )
  const [measured, changeMeasured] = useStored(
    `transient.measurements.${id}`,
    notChosen
  )
  // What comes out is the last voltage.
  const output = (
    channels.filter((_, k) => shown[k].unit === "V").at(-1) ?? channels.at(-1)
  )?.reading
  const chosen =
    measured.chosen ??
    (output ? usual.map((kind) => ({ reading: output, kind })) : [])

  const [hasBand, changeHasBand] = useStored(`transient.band.${id}`, true)
  const stretch = setup?.spectrum.stretch

  const [isWriting, setIsWriting] = useState(false)
  const [writeError, setWriteError] = useState<string | null>(null)
  async function everything() {
    setIsWriting(true)
    setWriteError(null)
    try {
      // The values as they were measured, whatever the coupling.
      return chartOf({
        result: await detail.everyStep(),
        channels,
        shown: shown.map((each) => ({
          ...each,
          look: { ...each.look, isAc: false },
        })),
        hiddenTraces,
        isDark: false,
      })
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

  return (
    <ChartPanel
      storageKey={`transient.chart.${id}`}
      label="Transient"
      title={`${history?.project ?? ""} - transient`}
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
          {result && (
            <ScopeBar scope={scope} channels={shown} isDark={isDark} />
          )}
        </>
      }
      pointedAt={
        pointedAt === null || !result?.traces
          ? null
          : rowOf(pointedAt, result.traces.unit)
      }
      viewMenu={
        <>
          <label className="flex min-h-7 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={hasBand}
              onChange={() => changeHasBand((current) => !current)}
              className="size-4 accent-primary"
            />
            Part of the spectrum
          </label>
          {result?.traces && (
            <TracesList
              name={result.traces.name}
              unit={result.traces.unit}
              values={result.traces.values}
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
          )}
        </>
      }
      frame={result ? scope.frame : undefined}
      overlay={(places) => (
        <>
          {hasBand && stretch && (
            <WindowBand places={places} stretch={stretch} />
          )}
          <ScopeMarkers
            places={places}
            scales={chart?.scales ?? []}
            channels={shown}
            scope={scope}
            isDark={isDark}
            onLook={changeLook}
          />
        </>
      )}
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
      tools={
        <>
          <ToolButton
            name="Measurements"
            aria-pressed={!measured.isHidden}
            className={cn(
              !measured.isHidden && "bg-accent text-accent-foreground"
            )}
            onClick={() =>
              changeMeasured((current) => ({
                ...current,
                isHidden: !current.isHidden,
              }))
            }
          >
            <Ruler />
          </ToolButton>
          <HistoryTools undo={undo} redo={redo} />
        </>
      }
    >
      {!measured.isHidden && run.result && (
        <MeasurementBar
          kinds={measurementKinds}
          help={measurementsHelp}
          chosen={chosen}
          channels={shown}
          describe={(kind, reading) =>
            describeMeasurement(
              kind,
              standing === "current"
                ? tracesInSight.map((trace) =>
                    curveOf(run.result!, reading, trace)
                  )
                : [],
              shown.find(({ key }) => key === reading)?.unit ?? ""
            )
          }
          isDark={isDark}
          onChange={(next) =>
            changeMeasured((current) => ({ ...current, chosen: next }))
          }
        />
      )}
      <SweepChannels
        channels={channels}
        shown={shown}
        readings={readings}
        sizes={sizesOf(result, channels)}
        isDark={isDark}
        autos={shown.map((channel) => {
          const scale = chart?.scales.find(({ id }) => id === scaleOf(channel))
          return scale?.range
            ? {
                perDivision: Number(scale.step),
                offset: (scale.range[0] + scale.range[1]) / 2,
              }
            : null
        })}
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
