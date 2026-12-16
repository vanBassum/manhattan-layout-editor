import { useMemo } from "react"

import type { Design } from "@/viewer/design"
import { ErrorBar } from "@/viewer/ErrorBar"
import { Field } from "@/viewer/panel/Field"
import { HistorySection } from "@/viewer/panel/HistorySection"
import { SelectionSection } from "@/viewer/panel/SelectionSection"
import { SidePanel } from "@/viewer/panel/SidePanel"
import { ProjectFrame } from "@/viewer/ProjectFrame"
import { findSelected } from "@/viewer/selection"
import { AnalysisMenu } from "@/viewer/simulation/AnalysisMenu"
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
import { TrimmersSection } from "@/viewer/simulation/TrimmersSection"
import {
  useOperatingPoint,
  type OperatingPoint,
} from "@/viewer/simulation/useOperatingPoint"
import { useDesign } from "@/viewer/useDesign"
import { useProject } from "@/viewer/useProject"

/**
 * A project on its bench: the schematic with what is measured in it. It measures by itself, as soon as anything
 * changes, and only shows what was measured of the circuit as it is now.
 */
export function SimulationPage() {
  const project = useProject()
  const { history, version, changes, draft, select } = project
  const { data: drawn, error: designError } = useDesign(
    project.id,
    "schematic",
    version,
    changes
  )

  const operatingPoint = useOperatingPoint(project.id, version, changes)
  const {
    data: measured,
    isPlaceholderData,
    isFetching,
    error,
  } = operatingPoint

  const isFresh = measured !== undefined && !isPlaceholderData && !isFetching
  const state: MeasurementState = isFresh
    ? measured.measurement.status
    : error
      ? "failed"
      : "measuring"

  const design = useMemo(
    () => drawn && withReadings(drawn, isFresh ? measured : undefined),
    [drawn, measured, isFresh]
  )
  const selected = design ? findSelected(design, project.selection) : null
  const readings = measured?.measurement.readings

  return (
    <ProjectFrame
      project={project}
      name="simulation"
      design={design}
      designError={designError}
      selected={selected}
      tools={<SimulationTools />}
      messages={
        state === "failed" && error && <ErrorBar message={error.message} />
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
              draft={draft}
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
              <SourcesSection bench={measured.bench} draft={draft} />
              {measured.bench.trimmers.length > 0 && (
                <TrimmersSection bench={measured.bench} draft={draft} />
              )}
              <TemperatureSection bench={measured.bench} draft={draft} />
              <ModelsSection bench={measured.bench} draft={draft} />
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
