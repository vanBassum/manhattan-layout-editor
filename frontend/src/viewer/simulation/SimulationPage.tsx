import { useMemo } from "react"

import type { Design } from "@/viewer/design"
import { summaryOf, type CircuitEdit } from "@/viewer/edits"
import { ErrorBar } from "@/viewer/ErrorBar"
import { Field } from "@/viewer/panel/Field"
import { HistorySection } from "@/viewer/panel/HistorySection"
import { SelectionSection } from "@/viewer/panel/SelectionSection"
import { SidePanel } from "@/viewer/panel/SidePanel"
import { ProjectFrame } from "@/viewer/ProjectFrame"
import { findSelected } from "@/viewer/selection"
import { AnalysisMenu } from "@/viewer/simulation/AnalysisMenu"
import { isTried } from "@/viewer/simulation/bench"
import {
  MeasurementStatus,
  type MeasurementState,
} from "@/viewer/simulation/MeasurementStatus"
import { ModelsSection } from "@/viewer/simulation/ModelsSection"
import { Reading } from "@/viewer/simulation/Reading"
import { readingsOf } from "@/viewer/simulation/readings"
import { ReadingsPanel } from "@/viewer/simulation/ReadingsPanel"
import { SimulationTools } from "@/viewer/simulation/SimulationTools"
import { SourcesSection } from "@/viewer/simulation/SourcesSection"
import { TemperatureSection } from "@/viewer/simulation/TemperatureSection"
import { TrialBar } from "@/viewer/simulation/TrialBar"
import { TrimmersSection } from "@/viewer/simulation/TrimmersSection"
import {
  useOperatingPoint,
  type OperatingPoint,
} from "@/viewer/simulation/useOperatingPoint"
import { useTrial } from "@/viewer/simulation/useTrial"
import { useDesign } from "@/viewer/useDesign"
import { useProject } from "@/viewer/useProject"

const nothingTried: CircuitEdit[] = []

/**
 * A project on its bench: the schematic with what is measured in it. It measures by itself, as soon as anything
 * changes, and only shows what was measured of the circuit as it is now.
 */
export function SimulationPage() {
  const project = useProject()
  const { history, version, isCurrent, change, select } = project
  const { data: drawn, error: designError } = useDesign(
    project.id,
    "schematic",
    version
  )

  const trial = useTrial(project.id)
  // What is tried is about the design as it is now, and an old version cannot be changed.
  const isTrying = trial.isOn && isCurrent
  const tried = isTrying ? trial.edits : nothingTried
  const operatingPoint = useOperatingPoint(project.id, version, tried)
  const {
    data: measured,
    isPlaceholderData,
    isFetching,
    error,
  } = operatingPoint

  const isChanging = change.isPending || trial.attempt.isPending
  const isFresh =
    measured !== undefined && !isPlaceholderData && !isFetching && !isChanging
  const state: MeasurementState = isFresh
    ? measured.measurement.status
    : error && !isChanging
      ? "failed"
      : "measuring"

  const design = useMemo(
    () => drawn && withMeasured(drawn, measured, isFresh, tried),
    [drawn, measured, isFresh, tried]
  )
  const selected = design ? findSelected(design, project.selection) : null
  const readings = measured?.measurement.readings

  const onChange =
    isCurrent && isFresh
      ? (edit: CircuitEdit) => {
          // Only the last answer counts, also when it is no.
          change.reset()
          trial.attempt.reset()
          const on = measured.bench.version
          return isTrying ? trial.add(on, edit) : project.save(on, [edit])
        }
      : null

  async function keep() {
    if (await project.save(version!, tried)) {
      trial.stop()
    }
  }

  return (
    <ProjectFrame
      project={project}
      name="simulation"
      design={design}
      designError={designError}
      selected={selected}
      {...(isTrying && {
        undo: {
          summary: trial.last && summaryOf([trial.last]),
          take: trial.last && !isChanging ? trial.undo : undefined,
        },
        redo: { summary: undefined, take: undefined },
      })}
      tools={
        <SimulationTools
          isTrying={isTrying}
          onTry={
            !isCurrent || isChanging || tried.length > 0
              ? undefined
              : isTrying
                ? trial.stop
                : trial.start
          }
        />
      }
      messages={
        <>
          {isTrying && (
            <TrialBar
              edits={tried}
              isPending={isChanging}
              onKeep={() => void keep()}
              onDiscard={trial.stop}
            />
          )}
          {trial.attempt.error && (
            <ErrorBar
              message={trial.attempt.error.message}
              onClose={trial.attempt.reset}
            />
          )}
          {state === "failed" && error && <ErrorBar message={error.message} />}
        </>
      }
      left={
        <ReadingsPanel
          status={
            <MeasurementStatus
              state={state}
              measurement={isFresh ? measured.measurement : undefined}
              onMeasureAgain={() => void operatingPoint.refetch()}
            />
          }
          measurement={measured?.measurement}
          isFresh={isFresh}
          selected={selected}
          onSelect={select}
        />
      }
      right={
        <SidePanel side="right" title="Simulation" initialWidth={320}>
          <AnalysisMenu />
          {design && (
            <SelectionSection
              design={design}
              selected={selected}
              onSelect={select}
              onSetValue={
                onChange &&
                ((reference, value) =>
                  void onChange({ type: "set_value", reference, value }))
              }
              isValueTried={
                selected?.part
                  ? isTried(tried, {
                      type: "set_value",
                      reference: selected.part.reference,
                      value: "",
                    })
                  : false
              }
            >
              {selected &&
                readings &&
                readingsOf(readings, selected).map(([name, text]) => (
                  <Field key={name} name={name}>
                    <Reading text={text} isFresh={isFresh} />
                  </Field>
                ))}
            </SelectionSection>
          )}
          {measured && (
            <>
              <SourcesSection
                bench={measured.bench}
                tried={tried}
                onChange={onChange}
              />
              {measured.bench.trimmers.length > 0 && (
                <TrimmersSection
                  bench={measured.bench}
                  tried={tried}
                  onChange={onChange}
                />
              )}
              <TemperatureSection
                bench={measured.bench}
                tried={tried}
                onChange={onChange}
              />
              <ModelsSection
                bench={measured.bench}
                tried={tried}
                onChange={onChange}
                error={trial.attempt.error ?? change.error}
              />
            </>
          )}
          {history && (
            <HistorySection
              history={history}
              shown={version}
              onShow={project.show}
            />
          )}
        </SidePanel>
      }
    />
  )
}

const layersOfReadings = new Set<string | null>([
  "voltages",
  "currents",
  "powers",
])

/** The design with what is tried on it, drawn with its readings when those are of this moment. */
function withMeasured(
  design: Design,
  measured: OperatingPoint | undefined,
  isFresh: boolean,
  tried: CircuitEdit[]
): Design {
  const values = new Map(
    tried.flatMap((edit) =>
      edit.type === "set_value" ? [[edit.reference, edit.value]] : []
    )
  )
  return {
    ...design,
    parts: design.parts.map((part) => ({
      ...part,
      value: values.get(part.reference) ?? part.value,
    })),
    // While a newer version is measured, its own drawing is already there.
    drawing:
      measured && measured.bench.version === design.status.version
        ? {
            // Without the readings, so that the drawing does not move when they come.
            bounds: design.drawing.bounds,
            items: isFresh
              ? measured.drawing.items
              : measured.drawing.items.filter(
                  ({ layer }) => !layersOfReadings.has(layer)
                ),
          }
        : design.drawing,
  }
}
