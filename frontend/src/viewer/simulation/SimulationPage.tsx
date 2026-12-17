import { useMemo } from "react"

import { SelectMenu } from "@/components/SelectMenu"
import { Choice } from "@/drafts/Choice"
import { isBlocked } from "@/drafts/useDraft"
import { useStored } from "@/settings/useStored"
import { isAbout, type CardSubject, type OpenCard } from "@/viewer/canvas/cards"
import type { Design } from "@/viewer/design"
import { ErrorBar } from "@/viewer/ErrorBar"
import { HistorySection } from "@/viewer/panel/HistorySection"
import { SidePanel } from "@/viewer/panel/SidePanel"
import { ProjectFrame } from "@/viewer/ProjectFrame"
import { ProjectLayout } from "@/viewer/ProjectLayout"
import { useAcView } from "@/viewer/simulation/ac/useAcView"
import {
  analyses,
  type Analysis,
  type ResultView,
} from "@/viewer/simulation/analysis"
import type { AnalysisView } from "@/viewer/simulation/analysisView"
import { findingsOfPoint } from "@/viewer/simulation/limits/limits"
import { LimitsSection } from "@/viewer/simulation/limits/LimitsSection"
import { MeasurementStatus } from "@/viewer/simulation/MeasurementStatus"
import { ModelsSection } from "@/viewer/simulation/ModelsSection"
import { ProbeCard } from "@/viewer/simulation/ProbeCard"
import { Problems } from "@/viewer/simulation/Problems"
import { RunButton } from "@/viewer/simulation/RunButton"
import { SourcesSection } from "@/viewer/simulation/SourcesSection"
import { useSweepState } from "@/viewer/simulation/sweep/useSweepState"
import { useSweepView } from "@/viewer/simulation/sweep/useSweepView"
import { TemperatureSection } from "@/viewer/simulation/TemperatureSection"
import { useTransientView } from "@/viewer/simulation/transient/useTransientView"
import { TrimmersSection } from "@/viewer/simulation/TrimmersSection"
import { useOperatingPoint } from "@/viewer/simulation/useOperatingPoint"
import { ViewButtons } from "@/viewer/simulation/ViewButtons"
import { useDesign } from "@/viewer/useDesign"
import { useProject } from "@/viewer/useProject"

const noCards: OpenCard[] = []

/**
 * A project on its bench: what an analysis gives, in the schematic or as a graph. A single measurement is done by itself,
 * as soon as anything changes; all the others when somebody asks for them.
 */
export function SimulationPage() {
  const project = useProject()
  // Another project starts with nothing picked.
  return <Bench key={project.id} project={project} />
}

function Bench({ project }: { project: ReturnType<typeof useProject> }) {
  const { id, history, version, changes, draft } = project
  const [analysis, chooseAnalysis] = useStored<Analysis>(
    `analysis.${id}`,
    "operating-point"
  )
  const isAtRest = analysis === "operating-point"
  const state = useSweepState(project)
  const [chosenView, chooseView] = useStored<ResultView | null>(
    isAtRest ? `view.${id}` : `view.${analysis}.${id}`,
    null
  )
  const hasGraph = !isAtRest || state.isEnabled
  const view: ResultView = hasGraph ? (chosenView ?? "graph") : "schematic"
  const isInSchematic = view === "schematic"

  const sweep = useSweepView(
    project,
    state,
    isAtRest,
    // It starts with its graph, whatever somebody looked at the last time.
    () => chooseView(() => null)
  )
  const views: Record<Analysis, AnalysisView> = {
    "operating-point": sweep,
    ac: useAcView(project, analysis === "ac", isInSchematic),
    transient: useTransientView(project, analysis === "transient", view),
  }
  const shown = views[analysis]
  const { point } = shown

  const { data: drawn, error: designError } = useDesign(
    id,
    "schematic",
    version,
    changes
  )
  const { setup } = state
  const operatingPoint = useOperatingPoint(
    id,
    version,
    changes,
    sweep.at,
    // Until it is known whether there is a sweep, it is not known either whether this is in sight.
    isInSchematic &&
      point === null &&
      (setup !== undefined || state.error !== null)
  )

  // The schematic shows one of both: the circuit at rest, or what the analysis has at the point that was picked.
  const isFresh = point
    ? point.isFresh
    : operatingPoint.data !== undefined &&
      !operatingPoint.isPlaceholderData &&
      !operatingPoint.isFetching
  const atRest = !point && isFresh ? operatingPoint.data : undefined
  const error = point ? point.error : operatingPoint.error
  const items = point ? point.measured?.items : atRest?.drawing.items
  const stretches = point ? point.measured?.stretches : atRest?.stretches
  const things = point ? point.things : (operatingPoint.data?.things ?? [])
  const design = useWithReadings(drawn, items)

  const limits = setup?.limits
  const temperature = operatingPoint.data?.measurement.temperature
  const checks = point
    ? point.limits && { of: point.limits.checksOf, about: point.limits.about }
    : {
        of: (part: string) =>
          atRest?.checks.filter((check) => check.part === part) ?? [],
        about:
          temperature === undefined ? null : `In air of ${temperature} °C.`,
      }
  const findings = !isInSchematic
    ? shown.findings
    : point
      ? (point.limits?.findings ?? null)
      : atRest?.measurement.limits
        ? findingsOfPoint(atRest.measurement.limits)
        : null

  const [cards, changeCards] = useStored(`probes.${id}`, noCards)

  function about(subject: CardSubject, isOpen: boolean) {
    const part =
      subject.kind === "part"
        ? design?.parts.find((p) => p.reference === subject.part)
        : undefined
    const wire = subject.kind === "wire" ? stretches?.[subject.wire] : undefined
    return (
      <ProbeCard
        part={part}
        wire={wire}
        isOpen={isOpen}
        version={version}
        draft={draft}
        things={things}
        isFresh={isFresh}
        limits={limits}
        checks={
          checks && { ...checks, about: point || isOpen ? checks.about : null }
        }
        belowReading={point?.belowReading}
        curves={
          part ? shown.curvesOf({ part }) : wire ? shown.curvesOf({ wire }) : []
        }
        onOpenGraph={() => chooseView(() => "graph")}
      />
    )
  }

  /** Opens a card on a part that something is said about. */
  function showPart(reference: string) {
    const area = design?.parts.find((p) => p.reference === reference)?.area
    const subject: CardSubject = { kind: "part", part: reference }
    if (area) {
      const [left, top, width, height] = area
      changeCards((all) => [
        ...all.filter((card) => !isAbout(card, subject)),
        {
          subject,
          at: [left + width + 1, top],
          from: [left + width / 2, top + height / 2],
        },
      ])
    }
  }

  const bench = setup && {
    bench: setup.bench,
    draft,
    overrides: shown.overrides,
  }
  const { pendingChannels, run, start } = shown.state
  const viewButtons = (
    <ViewButtons
      view={view}
      hasSpectrum={shown.spectrum !== undefined}
      noGraph={
        hasGraph
          ? null
          : "An operating point is one point. Switch the sweep on for a graph."
      }
      onChange={(next) => chooseView(() => next)}
    />
  )
  const panel = (
    <SidePanel
      side="right"
      title="Simulation"
      badge={
        !isInSchematic || point?.hasStatus ? (
          shown.status
        ) : (
          <MeasurementStatus
            state={
              atRest?.measurement.status ?? (error ? "failed" : "measuring")
            }
            measurement={atRest?.measurement}
            onMeasureAgain={
              point?.onMeasureAgain ?? (() => void operatingPoint.refetch())
            }
          />
        )
      }
      initialWidth={320}
    >
      <div className="border-b p-2">
        <SelectMenu
          label="Analysis"
          value={analysis}
          options={Object.entries(analyses).map(([value, name]) => ({
            value,
            name,
          }))}
          onChange={(next) => chooseAnalysis(() => next as Analysis)}
        />
      </div>
      {isInSchematic && atRest && atRest.measurement.status !== "valid" && (
        <Problems measurement={atRest.measurement} onShow={showPart} />
      )}
      {shown.settings}
      {pendingChannels && isBlocked(pendingChannels) && (
        <div className="border-b px-3.5 py-2 text-[13px]">
          <Choice pending={pendingChannels} draft={draft} />
        </div>
      )}
      {bench && (
        <>
          <SourcesSection {...bench} notes={shown.sourceNotes} />
          {bench.bench.trimmers.length > 0 && <TrimmersSection {...bench} />}
          <TemperatureSection {...bench} />
          <ModelsSection {...bench} />
          <LimitsSection
            limits={setup.limits}
            findings={findings}
            draft={draft}
            onShow={(reference) => {
              chooseView(() => "schematic")
              showPart(reference)
            }}
          />
        </>
      )}
      {history && (
        <HistorySection
          history={history}
          shown={version}
          onShow={project.show}
          id="simulation.history"
          isOpenAtFirst={false}
        />
      )}
    </SidePanel>
  )
  const errors = [shown.state.error?.message, run.error].filter(
    (text) => text != null
  )

  return (
    <>
      {hasGraph && (
        <RunButton
          progress={run.progress}
          canRun={start !== null}
          onRun={() => start?.()}
          onCancel={run.cancel}
        />
      )}
      {!isInSchematic ? (
        <ProjectLayout project={project} right={panel}>
          {(view === "spectrum" ? shown.spectrum! : shown.graph)({
            errors,
            lead: viewButtons,
            onShowInSchematic: () => chooseView(() => "schematic"),
          })}
        </ProjectLayout>
      ) : (
        <ProjectFrame
          project={project}
          name="simulation"
          design={design}
          designError={designError}
          selected={null}
          probes={{
            wires: stretches ?? [],
            height: point?.cardHeight ?? 290,
            about,
            isWarned: (subject) =>
              subject.kind === "part" &&
              (checks?.of(subject.part) ?? []).some(
                ({ outcome }) => outcome === "exceeded"
              ),
            open: cards,
            onChange: changeCards,
          }}
          lead={viewButtons}
          messages={
            <>
              {error && <ErrorBar message={error.message} />}
              {errors.map((message) => (
                <ErrorBar key={message} message={message} />
              ))}
              {hasGraph && (
                <p
                  role="status"
                  className="flex min-h-8 items-center gap-2 border-b px-3 text-[13px] text-muted-foreground"
                >
                  {shown.explanation}
                </p>
              )}
            </>
          }
          foot={point?.foot}
          right={panel}
        />
      )}
    </>
  )
}

/** The design, with what was measured of it as it is now in the drawing. */
const useWithReadings = (
  design: Design | undefined,
  items: Design["drawing"]["items"] | undefined
) =>
  useMemo(
    () =>
      design && items
        ? {
            ...design,
            // With its own bounds, so that the drawing does not move when the readings come.
            drawing: { bounds: design.drawing.bounds, items },
          }
        : design,
    [design, items]
  )
