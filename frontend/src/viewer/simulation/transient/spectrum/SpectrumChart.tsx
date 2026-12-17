import { cn } from "cn"
import { Ruler, Table2 } from "lucide-react"
import { useCallback, useMemo, useState } from "react"

import { ChartPanel } from "@/chart/ChartPanel"
import { ToolButton } from "@/components/ToolButton"
import { useIsDark } from "@/settings/useIsDark"
import { useStored } from "@/settings/useStored"
import { ErrorBar } from "@/viewer/ErrorBar"
import { VersionMessages } from "@/viewer/ProjectLayout"
import type { GraphFrame } from "@/viewer/simulation/analysisView"
import {
  rowOf,
  type ShownChannel,
} from "@/viewer/simulation/channels/channelChart"
import { useLooks, type Look } from "@/viewer/simulation/channels/looks"
import { spectrumMeasurementsHelp } from "@/viewer/simulation/help"
import { HistoryTools } from "@/viewer/simulation/HistoryTools"
import { NoteList } from "@/viewer/simulation/NoteList"
import { noHidden } from "@/viewer/simulation/sweep/hiddenTraces"
import { TracesList } from "@/viewer/simulation/sweep/TracesList"
import { MeasurementBar } from "@/viewer/simulation/transient/MeasurementBar"
import {
  chartOfSpectrum,
  notesOfSpectrum,
  sizesOfSpectrum,
  spectrumOf,
  unitAt,
  usualLook,
} from "@/viewer/simulation/transient/spectrum/spectrum"
import { HarmonicTable } from "@/viewer/simulation/transient/spectrum/HarmonicTable"
import { SpectrumChannels } from "@/viewer/simulation/transient/spectrum/SpectrumChannels"
import {
  describeSpectrum,
  spectrumKinds,
  usualKinds,
  type SpectrumKind,
} from "@/viewer/simulation/transient/spectrum/spectrumMeasurements"
import { SpectrumMenu } from "@/viewer/simulation/transient/spectrum/SpectrumMenu"
import { SpectrumProblemBar } from "@/viewer/simulation/transient/spectrum/SpectrumProblemBar"
import { WindowStrip } from "@/viewer/simulation/transient/spectrum/WindowStrip"
import { curveOf } from "@/viewer/simulation/transient/transient"
import type { TransientState } from "@/viewer/simulation/transient/useTransientState"
import type { Project } from "@/viewer/useProject"

interface Props extends GraphFrame {
  project: Project
  state: TransientState
  /** Under which the browser remembers the colours of the channels, which are those over the time. */
  looksKey: string
}

const noTable: { isShown: boolean; reading: string | null } = {
  isShown: false,
  reading: null,
}

const notChosen: {
  chosen: { reading: string; kind: SpectrumKind }[] | null
  isHidden: boolean
} = { chosen: null, isHidden: false }

/** Which frequencies the channels are made of. It is the same measurement as over the time. */
export function SpectrumChart({
  project,
  state,
  looksKey,
  errors,
  lead,
}: Props) {
  const { id, history, undo, redo } = project
  const { channels, setup, run, problems, changeSpectrum } = state
  const { result } = run
  // With other settings the spectrum is not what is asked for, although the curves over the time are.
  const standing =
    state.standing === "current" && state.lacksExtra
      ? "unknown"
      : state.standing
  const isDark = useIsDark()
  const [look, changeLook] = useStored(`spectrum.look.${id}`, usualLook)
  const names = channels.map(({ reading }) => reading)
  const {
    looks: colours,
    changeLook: changeColour,
    keepHues,
  } = useLooks(looksKey, names)
  // A scale means nothing in another unit.
  const { looks: scales, changeLook: changeScale } = useLooks(
    `spectrum.looks.${id}`,
    names.map((name) => `${look.level} ${name}`)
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
  const units = useMemo(
    () => new Map(setup?.readings.map(({ name, unit }) => [name, unit])),
    [setup]
  )
  const shown = channels.map(({ reading }, k): ShownChannel => ({
    key: reading,
    title: reading,
    unit: unitAt(look.level, units.get(reading)),
    look: {
      ...scales[k],
      hue: colours[k].hue,
      isHidden: colours[k].isHidden,
    },
  }))
  const onLook = (key: string, { hue, isHidden, ...scale }: Partial<Look>) => {
    if (hue !== undefined) {
      changeColour(key, { hue })
    }
    if (isHidden !== undefined) {
      changeColour(key, { isHidden })
    }
    if (Object.keys(scale).length > 0) {
      changeScale(`${look.level} ${key}`, scale)
    }
  }

  const hasCurves =
    result?.spectrum?.traces.some(({ stretch }) => stretch !== null) ?? false
  const measurable = shown.filter(({ unit }) => unit !== undefined)
  const hues = shown
    .filter(({ look }) => !look.isHidden)
    .map(({ look }) => look.hue)
  const sizes = sizesOfSpectrum(result, shown, look.level)
  // New objects come with every render; only what is in them counts.
  const shownText = JSON.stringify(shown)
  const dataFor = useCallback(
    (isDark: boolean) =>
      chartOfSpectrum({
        result: result!,
        shown: JSON.parse(shownText) as ShownChannel[],
        look,
        hiddenTraces,
        isDark,
      }),
    [result, shownText, look, hiddenTraces]
  )

  const [table, changeTable] = useStored(`spectrum.table.${id}`, noTable)
  const [measured, changeMeasured] = useStored(
    `spectrum.measurements.${id}`,
    notChosen
  )
  // What comes out is usually the last voltage.
  const output = (
    channels.filter(({ reading }) => units.get(reading) === "V").at(-1) ??
    channels.at(-1)
  )?.reading
  const chosen =
    measured.chosen ??
    (output ? usualKinds.map((kind) => ({ reading: output, kind })) : [])
  const tracesInSight = (result?.spectrum?.traces ?? []).flatMap((_, trace) =>
    result?.traces && hiddenTraces.has(result.traces.values[trace])
      ? []
      : [trace]
  )

  const stretch = setup?.spectrum.stretch
  // As it is set now; only what came out of the measurement is known from the result alone.
  const problem =
    setup?.spectrum.problem ??
    (standing === "current"
      ? result?.spectrum?.traces
          .map(({ problem }) => problem)
          .find((each) => each !== null)
      : null)
  const trace = tracesInSight[0] ?? 0
  const curve = result && output ? curveOf(result, output, trace) : undefined
  const seconds = result?.curves[trace]?.seconds
  const hue = output ? colours[names.indexOf(output)].hue : 0
  const drawn = useMemo(
    () => (curve && seconds ? { seconds, values: curve.values, hue } : null),
    [curve, seconds, hue]
  )

  return (
    <ChartPanel
      storageKey={`spectrum.chart.${id}.${look.level}`}
      label="Spectrum"
      title={`${history?.project ?? ""} - spectrum`}
      dataFor={hasCurves ? dataFor : null}
      standing={standing}
      placeholder={
        run.progress
          ? "Measuring"
          : (problems[0] ??
            (problem
              ? "There is no spectrum of this measurement."
              : "Run the measurement to see its spectrum."))
      }
      messages={
        <>
          <VersionMessages project={project} />
          {errors.map((message) => (
            <ErrorBar key={message} message={message} />
          ))}
          {problem && (
            <SpectrumProblemBar problem={problem} onChange={state.change} />
          )}
          {result && standing === "current" && (
            <NoteList notes={notesOfSpectrum(result)} />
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
          <SpectrumMenu
            look={look}
            onChange={(update) =>
              changeLook((current) => ({ ...current, ...update }))
            }
          />
          {result?.traces && (
            <TracesList
              name={result.traces.name}
              unit={result.traces.unit}
              values={result.traces.values}
              hues={hues}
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
          <ToolButton
            name="Harmonics"
            aria-pressed={table.isShown}
            className={cn(table.isShown && "bg-accent text-accent-foreground")}
            onClick={() =>
              changeTable((current) => ({
                ...current,
                isShown: !current.isShown,
              }))
            }
          >
            <Table2 />
          </ToolButton>
          <HistoryTools undo={undo} redo={redo} />
        </>
      }
    >
      {!measured.isHidden && hasCurves && (
        <MeasurementBar
          kinds={spectrumKinds}
          isProminent
          help={spectrumMeasurementsHelp}
          chosen={chosen}
          channels={measurable}
          describe={(kind, reading) =>
            describeSpectrum(
              kind,
              standing === "current" && result
                ? tracesInSight.map((trace) =>
                    spectrumOf(result, reading, trace)
                  )
                : [],
              units.get(reading) ?? ""
            )
          }
          isDark={isDark}
          onChange={(next) =>
            changeMeasured((current) => ({ ...current, chosen: next }))
          }
        />
      )}
      {table.isShown && hasCurves && (
        <HarmonicTable
          channels={measurable}
          reading={
            measurable.some(({ key }) => key === table.reading)
              ? table.reading!
              : (output ?? measurable[0]?.key ?? "")
          }
          spectrumOf={(reading) =>
            standing === "current" && result
              ? spectrumOf(result, reading, trace)
              : null
          }
          unitOf={(reading) => units.get(reading) ?? ""}
          trace={
            result?.traces
              ? rowOf(result.traces.values[trace], result.traces.unit)
              : null
          }
          isDark={isDark}
          onReading={(reading) =>
            changeTable((current) => ({ ...current, reading }))
          }
        />
      )}
      {stretch && setup?.time && (
        <WindowStrip
          stretch={stretch}
          stop={setup.time.stop}
          curve={drawn}
          onChange={changeSpectrum}
        />
      )}
      <SpectrumChannels
        channels={channels}
        shown={shown}
        readings={readings}
        sizes={sizes}
        isDark={isDark}
        onChange={
          state.changeChannels &&
          ((next) => {
            keepHues(next.map(({ reading }) => reading))
            state.changeChannels?.(next)
          })
        }
        onLook={onLook}
      />
    </ChartPanel>
  )
}
