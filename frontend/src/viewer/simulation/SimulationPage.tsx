import { X } from "lucide-react"
import { useMemo, useState } from "react"

import { MiniChart } from "@/chart/MiniChart"
import { IconButton } from "@/components/IconButton"
import { quantity } from "@/components/quantity"
import { SelectMenu } from "@/components/SelectMenu"
import { Choice } from "@/drafts/Choice"
import { isBlocked } from "@/drafts/useDraft"
import { useStored } from "@/settings/useStored"
import { isAbout, type CardSubject, type OpenCard } from "@/viewer/canvas/cards"
import type { Design } from "@/viewer/design"
import { ErrorBar } from "@/viewer/ErrorBar"
import { Field } from "@/viewer/panel/Field"
import { HistorySection } from "@/viewer/panel/HistorySection"
import { PartValue } from "@/viewer/panel/PartValue"
import { SidePanel } from "@/viewer/panel/SidePanel"
import { ProjectFrame } from "@/viewer/ProjectFrame"
import { ProjectLayout } from "@/viewer/ProjectLayout"
import {
  analyses,
  type Analysis,
  type ResultView,
} from "@/viewer/simulation/analysis"
import {
  MeasurementStatus,
  type MeasurementState,
} from "@/viewer/simulation/MeasurementStatus"
import {
  findingsOfPoint,
  findingsOfSweep,
} from "@/viewer/simulation/limits/limits"
import { LimitNotes } from "@/viewer/simulation/limits/LimitNotes"
import { LimitsSection } from "@/viewer/simulation/limits/LimitsSection"
import { PartLimitsField } from "@/viewer/simulation/limits/PartLimitsField"
import { ModelsSection } from "@/viewer/simulation/ModelsSection"
import { Problems } from "@/viewer/simulation/Problems"
import { ReadingList } from "@/viewer/simulation/ReadingList"
import { thingsOf } from "@/viewer/simulation/readings"
import { RunButton } from "@/viewer/simulation/RunButton"
import { SourcesSection } from "@/viewer/simulation/SourcesSection"
import { describePoint } from "@/viewer/simulation/sweep/curves"
import {
  curvesOfPart,
  curvesOfWire,
  type PickedPoint,
} from "@/viewer/simulation/sweep/miniCurves"
import { sweptBy } from "@/viewer/simulation/sweep/sweep"
import { SweepChart } from "@/viewer/simulation/sweep/SweepChart"
import { SweepSection } from "@/viewer/simulation/sweep/SweepSection"
import { SweepStatus } from "@/viewer/simulation/sweep/SweepStatus"
import { useSweepState } from "@/viewer/simulation/sweep/useSweepState"
import { TemperatureSection } from "@/viewer/simulation/TemperatureSection"
import { TrimmersSection } from "@/viewer/simulation/TrimmersSection"
import {
  useOperatingPoint,
  type OperatingPoint,
} from "@/viewer/simulation/useOperatingPoint"
import { ViewButtons } from "@/viewer/simulation/ViewButtons"
import { useDesign } from "@/viewer/useDesign"
import { useProject } from "@/viewer/useProject"

const noCards: OpenCard[] = []
const analysis: Analysis = "operating-point"

/**
 * A project on its bench: what an analysis gives, in the schematic or as a graph. A single measurement is done by itself,
 * as soon as anything changes; a sweep when somebody asks for it.
 */
export function SimulationPage() {
  const project = useProject()
  // Another project starts with nothing picked.
  return <Bench key={project.id} project={project} />
}

function Bench({ project }: { project: ReturnType<typeof useProject> }) {
  const { id, history, version, changes, draft } = project
  const state = useSweepState(project)
  const { setup, sweep, isEnabled, standing, run } = state
  // An old result says nothing about what is set now. Without a sweep there is none to speak of.
  const result = isEnabled && standing === "current" ? run.result : null

  const [chosenView, chooseView] = useStored<ResultView | null>(
    `view.${id}`,
    null
  )
  const view: ResultView = isEnabled ? (chosenView ?? "graph") : "schematic"
  const [picked, setPicked] = useState<
    (PickedPoint & { curve: string; inputs: string }) | null
  >(null)
  const point = result && picked?.inputs === result.inputs ? picked : null

  const { data: drawn, error: designError } = useDesign(
    id,
    "schematic",
    version,
    changes
  )
  const at = useMemo(
    () =>
      point && result
        ? {
            x: result.x.values[point.x],
            trace: result.traces?.values[point.trace] ?? null,
            inputs: result.inputs,
          }
        : null,
    [point, result]
  )
  const operatingPoint = useOperatingPoint(
    id,
    version,
    changes,
    at,
    // Until it is known whether there is a sweep, it is not known either whether this is in sight.
    view === "schematic" && (setup !== undefined || state.error !== null)
  )
  const { data: measured, isPlaceholderData, isFetching } = operatingPoint
  const isFresh = measured !== undefined && !isPlaceholderData && !isFetching
  const measurement: MeasurementState = isFresh
    ? measured.measurement.status
    : operatingPoint.error
      ? "failed"
      : "measuring"
  const design = useMemo(
    () => drawn && withReadings(drawn, isFresh ? measured : undefined),
    [drawn, measured, isFresh]
  )

  const [cards, changeCards] = useStored(`probes.${id}`, noCards)
  const wires = isFresh ? measured.stretches : undefined
  const things = measured?.things ?? []
  const limits = setup?.limits
  const findings =
    view === "graph"
      ? result && findingsOfSweep(result)
      : isFresh && measured.measurement.limits
        ? findingsOfPoint(measured.measurement.limits)
        : null

  function about(subject: CardSubject, isOpen: boolean) {
    const part =
      subject.kind === "part"
        ? design?.parts.find((p) => p.reference === subject.part)
        : undefined
    const wire = subject.kind === "wire" ? wires?.[subject.wire] : undefined
    const curves = !result
      ? []
      : part
        ? curvesOfPart(result, part, point)
        : wire
          ? curvesOfWire(result, wire, point)
          : []
    const limited =
      part && limits?.parts.find((p) => p.reference === part.reference)
    const checks = isFresh
      ? measured.checks.filter((check) => check.part === part?.reference)
      : []
    return (
      <>
        {part && isOpen && part.value !== "" && version !== undefined && (
          <Field name="Value">
            <PartValue part={part} version={version} draft={draft} />
          </Field>
        )}
        {part && (
          <ReadingList
            things={thingsOf(things, { part: part.reference, net: null })}
            checks={checks}
            isFresh={isFresh}
          />
        )}
        {limits && limited && (
          <LimitNotes
            part={limited}
            limits={limits}
            checks={checks}
            temperature={measured?.measurement.temperature}
          />
        )}
        {limits && limited && isOpen && (
          <PartLimitsField part={limited} limits={limits} draft={draft} />
        )}
        {wire && (
          <>
            <Field name="Voltage">
              {wire.volts === null ? "–" : quantity(wire.volts, "V")}
            </Field>
            <Field name="Current">
              {wire.amps === null
                ? "Depends on how it is wired"
                : quantity(wire.amps, "A")}
            </Field>
          </>
        )}
        {curves.map((mini) =>
          isOpen ? (
            <button
              key={mini.name}
              type="button"
              title="Open the graph"
              className="block w-full rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              onClick={() => chooseView(() => "graph")}
            >
              <MiniChart {...mini} />
            </button>
          ) : (
            <MiniChart key={mini.name} {...mini} />
          )
        )}
      </>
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

  function toggleSweep(next: boolean) {
    state.change?.({ isEnabled: next })
    // It starts with its graph, whatever somebody looked at the last time.
    chooseView(() => null)
    setPicked(null)
  }

  const bench = setup && {
    bench: setup.bench,
    draft,
    overrides:
      isEnabled && sweep
        ? { targets: sweptBy(sweep), by: "Set by the sweep" }
        : undefined,
  }
  const viewButtons = (
    <ViewButtons
      view={view}
      noGraph={
        isEnabled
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
        view === "graph" ? (
          result && <SweepStatus result={result} />
        ) : (
          <MeasurementStatus
            state={measurement}
            measurement={isFresh ? measured.measurement : undefined}
            onMeasureAgain={() => void operatingPoint.refetch()}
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
          onChange={() => {}}
        />
      </div>
      {view === "schematic" &&
        isFresh &&
        measured.measurement.status !== "valid" && (
          <Problems measurement={measured.measurement} onShow={showPart} />
        )}
      <SweepSection state={state} draft={draft} onToggle={toggleSweep} />
      {state.pendingChannels && isBlocked(state.pendingChannels) && (
        <div className="border-b px-3.5 py-2 text-[13px]">
          <Choice pending={state.pendingChannels} draft={draft} />
        </div>
      )}
      {bench && (
        <>
          <SourcesSection {...bench} />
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
  const errors = [state.error?.message, run.error].filter(
    (text) => text != null
  )

  return (
    <>
      {isEnabled && (
        <RunButton
          progress={run.progress}
          canRun={state.start !== null}
          onRun={() => state.start?.()}
          onCancel={run.cancel}
        />
      )}
      {view === "graph" ? (
        <ProjectLayout project={project} right={panel}>
          <SweepChart
            project={project}
            channels={state.channels}
            readings={setup?.readings ?? []}
            result={run.result}
            standing={standing}
            isRunning={run.progress !== null}
            errors={errors}
            onChannels={state.changeChannels}
            picked={point}
            onPick={(next) =>
              setPicked(next && result && { ...next, inputs: result.inputs })
            }
            onShowInSchematic={() => chooseView(() => "schematic")}
            lead={viewButtons}
          />
        </ProjectLayout>
      ) : (
        <ProjectFrame
          project={project}
          name="simulation"
          design={design}
          designError={designError}
          selected={null}
          probes={{
            wires: wires ?? [],
            about,
            open: cards,
            onChange: changeCards,
          }}
          lead={viewButtons}
          messages={
            <>
              {operatingPoint.error && (
                <ErrorBar message={operatingPoint.error.message} />
              )}
              {errors.map((message) => (
                <ErrorBar key={message} message={message} />
              ))}
              {isEnabled && (
                <p
                  role="status"
                  className="flex min-h-8 items-center gap-2 border-b px-3 text-[13px] text-muted-foreground"
                >
                  {point && result ? (
                    <>
                      At
                      <strong className="font-medium text-foreground tabular-nums">
                        {describePoint(result, point)}
                      </strong>
                      <IconButton
                        label="Back to what is set on the bench"
                        size="icon-xs"
                        onClick={() => setPicked(null)}
                      >
                        <X />
                      </IconButton>
                    </>
                  ) : (
                    "With what is set on the bench, and not by the sweep. Click a curve in the graph to see that point here."
                  )}
                </p>
              )}
            </>
          }
          right={panel}
        />
      )}
    </>
  )
}

/** The design, with what was measured of it as it is now in the drawing. */
const withReadings = (
  design: Design,
  measured: OperatingPoint | undefined
): Design =>
  measured
    ? {
        ...design,
        drawing: {
          // Without the readings, so that the drawing does not move when they come.
          bounds: design.drawing.bounds,
          items: measured.drawing.items,
        },
      }
    : design
