import { HelpHint } from "@/components/HelpHint"
import type { ResultView } from "@/viewer/simulation/analysis"
import type { AnalysisView } from "@/viewer/simulation/analysisView"
import { momentHelp } from "@/viewer/simulation/help"
import {
  checksInTrace,
  findingsOfTransient,
} from "@/viewer/simulation/limits/limits"
import { PointStatus } from "@/viewer/simulation/PointStatus"
import { sweptBy } from "@/viewer/simulation/sweep/sweep"
import {
  extentOf,
  filmOfPart,
  filmOfWire,
  type Film,
} from "@/viewer/simulation/transient/film"
import { isUnsettled } from "@/viewer/simulation/transient/spectrum/spectrum"
import { SpectrumChart } from "@/viewer/simulation/transient/spectrum/SpectrumChart"
import {
  TimeStrip,
  TimeStripToCome,
} from "@/viewer/simulation/transient/TimeStrip"
import {
  describe,
  unitOfSource,
  type Signal,
} from "@/viewer/simulation/transient/transient"
import {
  looksKeyOf,
  TransientChart,
} from "@/viewer/simulation/transient/TransientChart"
import { describeMoment } from "@/viewer/simulation/transient/transientCurves"
import { TransientSections } from "@/viewer/simulation/transient/TransientSections"
import { TransientStatus } from "@/viewer/simulation/transient/TransientStatus"
import { useFilm } from "@/viewer/simulation/transient/useFilm"
import { useTransientState } from "@/viewer/simulation/transient/useTransientState"
import type { Project } from "@/viewer/useProject"

/** What happens over the time, and the whole circuit at one moment of it. */
export function useTransientView(
  project: Project,
  isInUse: boolean,
  view: ResultView
): AnalysisView {
  const state = useTransientState(project, isInUse)
  const { transient } = state
  const result =
    isInUse && state.standing === "current" ? state.run.result : null
  const {
    film,
    frame,
    index,
    moment,
    pick,
    query,
    show: showFrame,
  } = useFilm(project, result, isInUse && view === "schematic")
  const findings = result && findingsOfTransient(result)
  const isFresh =
    query.data !== undefined && !query.isPlaceholderData && !query.isFetching

  return {
    state,
    settings: (
      <TransientSections
        state={state}
        draft={project.draft}
        isSpectrum={view === "spectrum"}
      />
    ),
    status: result && (
      <TransientStatus
        result={result}
        isIncomplete={state.isIncomplete}
        isUnsettled={view === "spectrum" && isUnsettled(result)}
      />
    ),
    graph: (around) => (
      <TransientChart
        {...around}
        project={project}
        state={state}
        moment={moment}
        onPick={pick}
      />
    ),
    spectrum: (around) => (
      <SpectrumChart
        {...around}
        project={project}
        state={state}
        looksKey={looksKeyOf(project.id)}
      />
    ),
    findings,
    overrides:
      transient && transient.hasTraces !== false
        ? { targets: sweptBy(transient.traces), by: "Set by the sweep" }
        : undefined,
    sourceNotes: notesOf(transient?.signals),
    explanation:
      moment && result ? (
        <PointStatus
          text={describeMoment(result, moment.seconds, moment.trace)}
          backLabel="Back to the operating point"
          onBack={() => pick(null)}
        >
          <HelpHint {...momentHelp} />
        </PointStatus>
      ) : (
        "The DC operating point, with what is set on the bench and without the signals. Click a curve in the graph to see that moment here."
      ),
    curvesOf: ({ part, wire }) =>
      !film
        ? []
        : part
          ? filmOfPart(film, part, index)
          : filmOfWire(film, wire, index),
    point: moment && {
      error: query.error,
      isFresh,
      onMeasureAgain: () => void query.refetch(),
      measured: isFresh ? (frame ?? undefined) : undefined,
      things: frame?.things ?? query.data?.things ?? [],
      hasStatus: true,
      // It is about all of the measurement: what is too much only for this moment can be allowed.
      limits: {
        findings,
        checksOf: (part) =>
          result ? checksInTrace(result, moment.trace, part) : [],
        about: "Over the whole measurement, and not at this moment.",
      },
      belowReading: (name) => film && <Extent film={film} name={name} />,
      cardHeight: 420,
      foot: film ? (
        <TimeStrip
          film={film}
          index={index}
          readings={state.channels.map(({ reading }) => reading)}
          looksKey={looksKeyOf(project.id)}
          onShow={showFrame}
        />
      ) : (
        !query.error && <TimeStripToCome />
      ),
    },
  }
}

/** How far a reading goes around the moment that shows. */
function Extent({ film, name }: { film: Film; name: string }) {
  const extent = extentOf(film, name)
  return (
    extent && (
      <p className="-mt-1.5 pb-0.5 text-right text-2xs leading-tight text-muted-foreground tabular-nums">
        {extent.range}
        {extent.mean !== null && ` · mean ${extent.mean}`}
      </p>
    )
  )
}

const notesOf = (signals: Signal[] = []): Record<string, string> =>
  Object.fromEntries(
    signals.flatMap((signal) =>
      signal.waveform && signal.kind === "voltage"
        ? [
            [
              signal.subject,
              `From t = 0: ${describe(signal.waveform, unitOfSource(signal))}`,
            ],
          ]
        : []
    )
  )
