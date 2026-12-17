import { useMemo, useState } from "react"

import type { Schemas } from "@/api/client"
import { HelpHint } from "@/components/HelpHint"
import { amplitudeOf, signalOf } from "@/viewer/simulation/ac/ac"
import { AcChart } from "@/viewer/simulation/ac/AcChart"
import { describePoint } from "@/viewer/simulation/ac/acCurves"
import { AcSections } from "@/viewer/simulation/ac/AcSections"
import { AcStatus } from "@/viewer/simulation/ac/AcStatus"
import { bodesOfPart, bodesOfWire } from "@/viewer/simulation/ac/bode"
import { useAcPoint } from "@/viewer/simulation/ac/useAcPoint"
import { useAcState } from "@/viewer/simulation/ac/useAcState"
import type { AnalysisView } from "@/viewer/simulation/analysisView"
import { smallSignalsHelp } from "@/viewer/simulation/help"
import { PointStatus } from "@/viewer/simulation/PointStatus"
import type { PickedPoint } from "@/viewer/simulation/sweep/miniCurves"
import { sweptBy } from "@/viewer/simulation/sweep/sweep"
import type { Project } from "@/viewer/useProject"

/** The frequency response, and the small signals everywhere at one point of it. */
export function useAcView(
  project: Project,
  isInUse: boolean,
  isInSchematic: boolean
): AnalysisView {
  const state = useAcState(project, isInUse)
  const { ac } = state
  const result =
    isInUse && state.standing === "current" ? state.run.result : null
  const [picked, setPicked] = useState<
    (PickedPoint & { curve: string; inputs: string }) | null
  >(null)
  const point = result && picked?.inputs === result.inputs ? picked : null
  // Exactly as the result has it, so that it is the same point as in the graph.
  const at = useMemo(
    () =>
      point && result
        ? {
            hertz: result.frequencies[point.x],
            trace: result.traces?.values[point.trace] ?? null,
            inputs: result.inputs,
          }
        : null,
    [point, result]
  )
  const { id, version, changes } = project
  const signals = useAcPoint(id, version, changes, at, isInSchematic)
  const isFresh =
    signals.data !== undefined &&
    !signals.isPlaceholderData &&
    !signals.isFetching
  const shown = at && isFresh ? signals.data : undefined

  return {
    state,
    settings: <AcSections state={state} draft={project.draft} />,
    status: result && (
      <AcStatus result={result} isIncomplete={state.isIncomplete} />
    ),
    graph: (frame) => (
      <AcChart
        {...frame}
        project={project}
        state={state}
        picked={point}
        onPick={(next) =>
          setPicked(next && result && { ...next, inputs: result.inputs })
        }
      />
    ),
    // An amplitude is not held against what a part can take.
    findings: null,
    overrides:
      ac && ac.hasTraces !== false
        ? { targets: sweptBy(ac.traces), by: "Set by the sweep" }
        : undefined,
    sourceNotes: notesOf(ac?.excitation),
    explanation:
      point && result ? (
        <PointStatus
          text={describePoint(result, point)}
          backLabel="Back to the operating point"
          onBack={() => setPicked(null)}
        >
          {result.ac.excitation && (
            <span>AC amplitudes, with {signalOf(result.ac.excitation)}</span>
          )}
          <HelpHint {...smallSignalsHelp} />
        </PointStatus>
      ) : (
        "The DC operating point that the small signals are around, with what is set on the bench. Click a curve in the graph to see the small signals at that frequency here."
      ),
    curvesOf: ({ part, wire }) =>
      !shown
        ? []
        : part
          ? bodesOfPart(shown.shapes, part)
          : bodesOfWire(shown.shapes, wire),
    point: at && {
      error: signals.error,
      isFresh,
      onMeasureAgain: () => void signals.refetch(),
      measured: shown && { ...shown, items: shown.drawing.items },
      things: signals.data?.things ?? [],
      hasStatus: isFresh,
      limits: null,
    },
  }
}

const notesOf = (
  excitation: Schemas["ExcitationData"] | null | undefined
): Record<string, string> =>
  excitation?.kind === "voltage"
    ? {
        [excitation.subject]: `+ ${amplitudeOf(excitation)} AC, see AC signal`,
      }
    : {}
