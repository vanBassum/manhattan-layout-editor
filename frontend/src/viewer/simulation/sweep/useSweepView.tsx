import { useMemo, useState } from "react"

import type { Schemas } from "@/api/client"
import type { AnalysisView } from "@/viewer/simulation/analysisView"
import { findingsOfSweep } from "@/viewer/simulation/limits/limits"
import { PointStatus } from "@/viewer/simulation/PointStatus"
import { describePoint } from "@/viewer/simulation/sweep/curves"
import {
  curvesOfPart,
  curvesOfWire,
  type PickedPoint,
} from "@/viewer/simulation/sweep/miniCurves"
import { sweptBy } from "@/viewer/simulation/sweep/sweep"
import { SweepChart } from "@/viewer/simulation/sweep/SweepChart"
import { SweepSection } from "@/viewer/simulation/sweep/SweepSection"
import { sweepReport } from "@/viewer/simulation/sweep/sweepReport"
import type { SweepState } from "@/viewer/simulation/sweep/useSweepState"
import type { Project } from "@/viewer/useProject"

/**
 * The circuit at rest, and its sweep. A point of that is a circuit at rest too, so the page measures it.
 * @param onToggle After the sweep was switched on or off.
 */
export function useSweepView(
  project: Project,
  state: SweepState,
  isInUse: boolean,
  onToggle: () => void
): AnalysisView & { at: Schemas["SweepPoint"] | null } {
  const { setup, sweep, standing, run } = state
  const isSwept = state.isEnabled && isInUse
  // An old result says nothing about what is set now. Without a sweep there is none to speak of.
  const result = isSwept && standing === "current" ? run.result : null
  const [picked, setPicked] = useState<
    (PickedPoint & { curve: string; inputs: string }) | null
  >(null)
  const point = result && picked?.inputs === result.inputs ? picked : null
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

  return {
    state,
    at,
    settings: (
      <SweepSection
        state={state}
        draft={project.draft}
        onToggle={(next) => {
          state.change?.({ isEnabled: next })
          setPicked(null)
          onToggle()
        }}
      />
    ),
    report: sweepReport(state, result),
    graph: (frame) => (
      <SweepChart
        {...frame}
        project={project}
        channels={state.channels}
        along={state.along}
        parameter={setup?.x?.name ?? run.result?.x.name ?? "The parameter"}
        readings={setup?.readings ?? []}
        result={run.result}
        standing={standing}
        isRunning={run.progress !== null}
        onChannels={state.changeChannels}
        onAlong={state.changeAlong}
        picked={point}
        onPick={(next) =>
          setPicked(next && result && { ...next, inputs: result.inputs })
        }
      />
    ),
    findings: result && findingsOfSweep(result),
    overrides:
      isSwept && sweep
        ? { targets: sweptBy(sweep.x, sweep.traces), by: "Set by the sweep" }
        : undefined,
    explanation:
      point && result ? (
        <PointStatus
          text={describePoint(result, point)}
          backLabel="Back to what is set on the bench"
          onBack={() => setPicked(null)}
        />
      ) : (
        "With what is set on the bench, and not by the sweep. Click a curve in the graph to see that point here."
      ),
    curvesOf: ({ part, wire }) =>
      !result
        ? []
        : part
          ? curvesOfPart(result, part, point)
          : curvesOfWire(result, wire, point),
    point: null,
  }
}
