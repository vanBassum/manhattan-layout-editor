import { useMemo, useState } from "react"

import type { Schemas } from "@/api/client"
import { MiniChart } from "@/chart/MiniChart"
import { HelpHint } from "@/components/HelpHint"
import { preciseQuantity } from "@/components/quantity"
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
  checksInTrace,
  findingsOfPoint,
  findingsOfSweep,
  findingsOfTransient,
} from "@/viewer/simulation/limits/limits"
import { amplitudeOf, signalOf } from "@/viewer/simulation/ac/ac"
import { AcChart } from "@/viewer/simulation/ac/AcChart"
import { describePoint as describeAcPoint } from "@/viewer/simulation/ac/acCurves"
import { AcSections } from "@/viewer/simulation/ac/AcSections"
import { AcStatus } from "@/viewer/simulation/ac/AcStatus"
import { bodesOfPart, bodesOfWire } from "@/viewer/simulation/ac/bode"
import { useAcPoint } from "@/viewer/simulation/ac/useAcPoint"
import { useAcState } from "@/viewer/simulation/ac/useAcState"
import { momentHelp, smallSignalsHelp } from "@/viewer/simulation/help"
import { LimitNotes } from "@/viewer/simulation/limits/LimitNotes"
import { LimitsSection } from "@/viewer/simulation/limits/LimitsSection"
import { PartLimitsField } from "@/viewer/simulation/limits/PartLimitsField"
import { ModelsSection } from "@/viewer/simulation/ModelsSection"
import { PointStatus } from "@/viewer/simulation/PointStatus"
import { Problems } from "@/viewer/simulation/Problems"
import { ReadingList } from "@/viewer/simulation/ReadingList"
import { thingsOf, withPhase } from "@/viewer/simulation/readings"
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
  describe,
  unitOfSource,
  type Signal,
} from "@/viewer/simulation/transient/transient"
import {
  extentOf,
  filmOfPart,
  filmOfWire,
} from "@/viewer/simulation/transient/film"
import {
  TimeStrip,
  TimeStripToCome,
} from "@/viewer/simulation/transient/TimeStrip"
import { describeMoment } from "@/viewer/simulation/transient/transientCurves"
import { useFilm } from "@/viewer/simulation/transient/useFilm"
import {
  looksKeyOf,
  TransientChart,
} from "@/viewer/simulation/transient/TransientChart"
import { TransientSections } from "@/viewer/simulation/transient/TransientSections"
import { TransientStatus } from "@/viewer/simulation/transient/TransientStatus"
import { useTransientState } from "@/viewer/simulation/transient/useTransientState"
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
  const isAc = analysis === "ac"
  const ac = useAcState(project, isAc)
  const isTransient = analysis === "transient"
  const transient = useTransientState(project, isTransient)
  const state = useSweepState(project)
  const { setup, sweep, standing, run } = state
  const isSwept = state.isEnabled && analysis === "operating-point"
  // An old result says nothing about what is set now. Without a sweep there is none to speak of.
  const result = isSwept && standing === "current" ? run.result : null
  const acResult = isAc && ac.standing === "current" ? ac.run.result : null
  const transientResult =
    isTransient && transient.standing === "current"
      ? transient.run.result
      : null

  const [chosenView, chooseView] = useStored<ResultView | null>(
    analysis === "operating-point" ? `view.${id}` : `view.${analysis}.${id}`,
    null
  )
  const hasGraph = isSwept || isAc || isTransient
  const view: ResultView = hasGraph ? (chosenView ?? "graph") : "schematic"
  const [picked, setPicked] = useState<
    (PickedPoint & { curve: string; inputs: string }) | null
  >(null)
  const point = result && picked?.inputs === result.inputs ? picked : null
  const acPoint = acResult && picked?.inputs === acResult.inputs ? picked : null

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
  // Exactly as the result has it, so that it is the same point as in the graph.
  const acAt = useMemo(
    () =>
      acPoint && acResult
        ? {
            hertz: acResult.frequencies[acPoint.x],
            trace: acResult.traces?.values[acPoint.trace] ?? null,
            inputs: acResult.inputs,
          }
        : null,
    [acPoint, acResult]
  )
  const film = useFilm(
    project,
    transientResult,
    isTransient && view === "schematic"
  )
  const operatingPoint = useOperatingPoint(
    id,
    version,
    changes,
    at,
    // Until it is known whether there is a sweep, it is not known either whether this is in sight.
    view === "schematic" &&
      acAt === null &&
      film.moment === null &&
      (setup !== undefined || state.error !== null)
  )
  const signals = useAcPoint(id, version, changes, acAt, view === "schematic")

  // The schematic shows one of both: the circuit at rest, or the small signals at a point of the frequency response.
  const isMoment = film.moment !== null
  const query = isMoment ? film.query : acAt ? signals : operatingPoint
  const isFresh =
    query.data !== undefined && !query.isPlaceholderData && !query.isFetching
  const atPoint = acAt ? signals.data : operatingPoint.data
  const measured = !isFresh
    ? undefined
    : isMoment
      ? film.frame
      : atPoint && { ...atPoint, items: atPoint.drawing.items }
  // An amplitude is not held against what a part can take, so those only come with the circuit at rest.
  const atRest = acAt || isMoment || !isFresh ? undefined : operatingPoint.data
  const shapes = acAt && isFresh ? signals.data?.shapes : undefined
  const measurement: MeasurementState =
    atRest?.measurement.status ?? (query.error ? "failed" : "measuring")
  const measuredItems = measured?.items
  const design = useMemo(
    () => drawn && withReadings(drawn, measuredItems),
    [drawn, measuredItems]
  )

  const [cards, changeCards] = useStored(`probes.${id}`, noCards)
  const wires = measured?.stretches
  const things =
    (isMoment ? film.frame?.things : undefined) ?? query.data?.things ?? []
  const limits = setup?.limits
  // At a moment it is about all of the measurement: what is too much only for that moment can be allowed.
  const findings =
    isTransient && (view === "graph" || isMoment)
      ? transientResult && findingsOfTransient(transientResult)
      : view === "graph"
        ? result && findingsOfSweep(result)
        : atRest?.measurement.limits
          ? findingsOfPoint(atRest.measurement.limits)
          : null

  const checksOf = (part: string) =>
    film.moment
      ? transientResult
        ? checksInTrace(transientResult, film.moment.trace, part)
        : []
      : (atRest?.checks.filter((check) => check.part === part) ?? [])
  const temperature = operatingPoint.data?.measurement.temperature

  /** How far a reading goes around the moment that shows. */
  function extentIn(name: string) {
    const extent = film.film && extentOf(film.film, name)
    return (
      extent && (
        <p className="-mt-1.5 pb-0.5 text-right text-[11px] leading-tight text-muted-foreground tabular-nums">
          {extent.range}
          {extent.mean !== null && ` · mean ${extent.mean}`}
        </p>
      )
    )
  }

  function about(subject: CardSubject, isOpen: boolean) {
    const part =
      subject.kind === "part"
        ? design?.parts.find((p) => p.reference === subject.part)
        : undefined
    const wire = subject.kind === "wire" ? wires?.[subject.wire] : undefined
    const curves = film.film
      ? part
        ? filmOfPart(film.film, part, film.index)
        : wire
          ? filmOfWire(film.film, wire, film.index)
          : []
      : part
        ? shapes
          ? bodesOfPart(shapes, part)
          : result
            ? curvesOfPart(result, part, point)
            : []
        : wire
          ? shapes
            ? bodesOfWire(shapes, wire)
            : result
              ? curvesOfWire(result, wire, point)
              : []
          : []
    const limited =
      part && limits?.parts.find((p) => p.reference === part.reference)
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
            isFresh={isFresh}
            more={isOpen ? extentIn : undefined}
          />
        )}
        {limits && limited && !acAt && (
          <LimitNotes
            part={limited}
            limits={limits}
            checks={checksOf(limited.reference)}
            isOpen={isOpen}
            about={
              isMoment
                ? "Over the whole measurement, and not at this moment."
                : isOpen && temperature !== undefined
                  ? `In air of ${temperature} °C.`
                  : null
            }
          />
        )}
        {limits && limited && isOpen && (
          <PartLimitsField part={limited} limits={limits} draft={draft} />
        )}
        {wire && (
          <>
            <Field name="Voltage" isRight>
              {wire.volts === null
                ? "–"
                : withPhase(wire.volts, "V", wire.voltsPhase, preciseQuantity)}
            </Field>
            <Field name="Current" isRight>
              {wire.amps === null
                ? "Depends on how it is wired"
                : withPhase(wire.amps, "A", wire.ampsPhase, preciseQuantity)}
              {wire.ampsPhase != null && ` into ${wire.currentInto}`}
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
    overrides: isAc
      ? ac.ac && ac.ac.hasTraces !== false
        ? { targets: sweptBy(ac.ac.traces), by: "Set by the sweep" }
        : undefined
      : isTransient
        ? transient.transient && transient.transient.hasTraces !== false
          ? {
              targets: sweptBy(transient.transient.traces),
              by: "Set by the sweep",
            }
          : undefined
        : isSwept && sweep
          ? { targets: sweptBy(sweep.x, sweep.traces), by: "Set by the sweep" }
          : undefined,
  }
  const shown = isAc ? ac : isTransient ? transient : state
  const sourceNotes = isAc
    ? notesOfExcitation(ac.ac?.excitation)
    : isTransient
      ? notesOfSignals(transient.transient?.signals)
      : undefined
  const viewButtons = (
    <ViewButtons
      view={view}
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
        isAc && (view === "graph" || (acAt && isFresh)) ? (
          acResult && (
            <AcStatus result={acResult} isIncomplete={ac.isIncomplete} />
          )
        ) : isTransient && (view === "graph" || isMoment) ? (
          transientResult && (
            <TransientStatus
              result={transientResult}
              isIncomplete={transient.isIncomplete}
            />
          )
        ) : view === "graph" ? (
          result && <SweepStatus result={result} />
        ) : (
          <MeasurementStatus
            state={measurement}
            measurement={atRest?.measurement}
            onMeasureAgain={() => void query.refetch()}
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
      {view === "schematic" &&
        atRest &&
        atRest.measurement.status !== "valid" && (
          <Problems measurement={atRest.measurement} onShow={showPart} />
        )}
      {isAc ? (
        <AcSections state={ac} draft={draft} />
      ) : isTransient ? (
        <TransientSections state={transient} draft={draft} />
      ) : (
        <SweepSection state={state} draft={draft} onToggle={toggleSweep} />
      )}
      {shown.pendingChannels && isBlocked(shown.pendingChannels) && (
        <div className="border-b px-3.5 py-2 text-[13px]">
          <Choice pending={shown.pendingChannels} draft={draft} />
        </div>
      )}
      {bench && (
        <>
          <SourcesSection {...bench} notes={sourceNotes} />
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
  const errors = [shown.error?.message, shown.run.error].filter(
    (text) => text != null
  )

  return (
    <>
      {hasGraph && (
        <RunButton
          progress={shown.run.progress}
          canRun={shown.start !== null}
          onRun={() => shown.start?.()}
          onCancel={shown.run.cancel}
        />
      )}
      {view === "graph" && isAc ? (
        <ProjectLayout project={project} right={panel}>
          <AcChart
            project={project}
            state={ac}
            errors={errors}
            picked={acPoint}
            onPick={(next) =>
              setPicked(
                next && acResult && { ...next, inputs: acResult.inputs }
              )
            }
            onShowInSchematic={() => chooseView(() => "schematic")}
            lead={viewButtons}
          />
        </ProjectLayout>
      ) : view === "graph" && isTransient ? (
        <ProjectLayout project={project} right={panel}>
          <TransientChart
            project={project}
            state={transient}
            errors={errors}
            moment={film.moment}
            onPick={film.pick}
            onShowInSchematic={() => chooseView(() => "schematic")}
            lead={viewButtons}
          />
        </ProjectLayout>
      ) : view === "graph" ? (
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
            height: isMoment ? 420 : 290,
            about,
            isWarned: (subject) =>
              subject.kind === "part" &&
              checksOf(subject.part).some(
                ({ outcome }) => outcome === "exceeded"
              ),
            open: cards,
            onChange: changeCards,
          }}
          lead={viewButtons}
          messages={
            <>
              {query.error && <ErrorBar message={query.error.message} />}
              {errors.map((message) => (
                <ErrorBar key={message} message={message} />
              ))}
              {hasGraph && (
                <p
                  role="status"
                  className="flex min-h-8 items-center gap-2 border-b px-3 text-[13px] text-muted-foreground"
                >
                  {point && result ? (
                    <PointStatus
                      text={describePoint(result, point)}
                      backLabel="Back to what is set on the bench"
                      onBack={() => setPicked(null)}
                    />
                  ) : acPoint && acResult ? (
                    <PointStatus
                      text={describeAcPoint(acResult, acPoint)}
                      backLabel="Back to the operating point"
                      onBack={() => setPicked(null)}
                    >
                      {acResult.ac.excitation && (
                        <span>
                          AC amplitudes, with {signalOf(acResult.ac.excitation)}
                        </span>
                      )}
                      <HelpHint {...smallSignalsHelp} />
                    </PointStatus>
                  ) : isAc ? (
                    "The DC operating point that the small signals are around, with what is set on the bench. Click a curve in the graph to see the small signals at that frequency here."
                  ) : film.moment && transientResult ? (
                    <PointStatus
                      text={describeMoment(
                        transientResult,
                        film.moment.seconds,
                        film.moment.trace
                      )}
                      backLabel="Back to the operating point"
                      onBack={() => film.pick(null)}
                    >
                      <HelpHint {...momentHelp} />
                    </PointStatus>
                  ) : isTransient ? (
                    "The DC operating point, with what is set on the bench and without the signals. Click a curve in the graph to see that moment here."
                  ) : (
                    "With what is set on the bench, and not by the sweep. Click a curve in the graph to see that point here."
                  )}
                </p>
              )}
            </>
          }
          foot={
            film.film ? (
              <TimeStrip
                film={film.film}
                index={film.index}
                readings={transient.channels.map(({ reading }) => reading)}
                looksKey={looksKeyOf(id)}
                onShow={film.show}
              />
            ) : (
              isMoment && !film.query.error && <TimeStripToCome />
            )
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
  items: Design["drawing"]["items"] | undefined
): Design =>
  items
    ? {
        ...design,
        drawing: {
          // Without the readings, so that the drawing does not move when they come.
          bounds: design.drawing.bounds,
          items,
        },
      }
    : design

/** What a source does besides its direct voltage, by its net. */
const notesOfExcitation = (
  excitation: Schemas["ExcitationData"] | null | undefined
): Record<string, string> =>
  excitation?.kind === "voltage"
    ? {
        [excitation.subject]: `+ ${amplitudeOf(excitation)} AC, see AC signal`,
      }
    : {}

const notesOfSignals = (signals: Signal[] = []): Record<string, string> =>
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
