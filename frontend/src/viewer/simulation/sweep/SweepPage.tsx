import { ArrowUpDown } from "lucide-react"

import { IconButton } from "@/components/IconButton"
import { useStored } from "@/settings/useStored"
import { Choice } from "@/drafts/Choice"
import { isBlocked } from "@/drafts/useDraft"
import { HistorySection } from "@/viewer/panel/HistorySection"
import { PanelSection } from "@/viewer/panel/PanelSection"
import { SidePanel } from "@/viewer/panel/SidePanel"
import { ProjectLayout } from "@/viewer/ProjectLayout"
import type { AnalysisPageProps } from "@/viewer/simulation/analysis"
import { tracesHelp, xAxisHelp } from "@/viewer/simulation/help"
import { ModelsSection } from "@/viewer/simulation/ModelsSection"
import { SourcesSection } from "@/viewer/simulation/SourcesSection"
import { AxisFields } from "@/viewer/simulation/sweep/AxisFields"
import { RunButton } from "@/viewer/simulation/RunButton"
import {
  stepBeforeSwap,
  swapped,
  sweptBy,
  type SwappedAxis,
  type SweepChannel,
  type SweepData,
} from "@/viewer/simulation/sweep/sweep"
import { SweepChart } from "@/viewer/simulation/sweep/SweepChart"
import { SweepStatus } from "@/viewer/simulation/sweep/SweepStatus"
import { useSweepRun, useSweepSetup } from "@/viewer/simulation/sweep/useSweep"
import { TemperatureSection } from "@/viewer/simulation/TemperatureSection"
import { TrimmersSection } from "@/viewer/simulation/TrimmersSection"

const noChannels: SweepChannel[] = []
const noMemory: SwappedAxis[] = []

/** The operating point while one or two parameters change, as curves. It is measured when somebody asks for it. */
export function SweepPage({ project, analysisMenu }: AnalysisPageProps) {
  const { id, history, version, changes, draft } = project
  const {
    data: setup,
    isPlaceholderData,
    error,
  } = useSweepSetup(id, version, changes)
  const isFresh = setup !== undefined && !isPlaceholderData
  const run = useSweepRun(id)
  const { result } = run

  // What somebody just chose shows at once, also when it cannot be done.
  const pending = draft?.pendingOf({ type: "set_sweep", sweep: null })
  const edit = pending?.change.edit
  const sweep = (edit?.type === "set_sweep" ? edit.sweep : null) ?? setup?.sweep
  const isStuck = pending !== undefined && isBlocked(pending)
  const change =
    draft && sweep && version !== undefined
      ? (update: Partial<SweepData>) =>
          draft.set(version, {
            type: "set_sweep",
            sweep: { ...sweep, ...update },
          })
      : null

  // Remembered for as long as it counts, also when the page is opened again.
  const [memory, remember] = useStored(`sweep.swap.${id}`, noMemory)
  function swap() {
    if (change && sweep) {
      const next = swapped(sweep, memory)
      remember(() => next.memory)
      change(next.sweep)
    }
  }

  const isOld =
    result !== null && (isStuck || (isFresh && setup.inputs !== result.inputs))
  const problems = !isFresh
    ? []
    : setup.problem
      ? [setup.problem]
      : setup.missing.map(({ message }) => message)
  // Leaving a field by the click on Run changes the sweep. Then nothing is known of it yet, and the backend says it.
  const canRun = version !== undefined && !isStuck && problems.length === 0

  const axis = {
    options: setup?.options ?? [],
    isUnsaved: pending !== undefined,
  }
  const bench = setup &&
    sweep && {
      bench: setup.bench,
      draft,
      overrides: { targets: sweptBy(sweep), by: "Set by the sweep" },
    }

  return (
    <ProjectLayout
      project={project}
      right={
        <SidePanel
          side="right"
          title="Simulation"
          badge={result && !isOld && <SweepStatus result={result} />}
          initialWidth={320}
        >
          {analysisMenu}
          {sweep && (
            <>
              <PanelSection id="sweep.x" title="X-axis" help={xAxisHelp}>
                <AxisFields
                  {...axis}
                  label="X-axis"
                  use="x"
                  axis={sweep.x}
                  stepBefore={stepBeforeSwap(sweep.x, memory)}
                  values={isFresh ? setup.x?.values : undefined}
                  onChange={change && ((x) => x && change({ x }))}
                />
              </PanelSection>
              <PanelSection
                id="sweep.traces"
                title="Traces"
                help={tracesHelp}
                action={
                  <IconButton
                    label="Swap x-axis and traces"
                    size="icon-sm"
                    className="text-muted-foreground"
                    disabled={!change || !sweep.traces}
                    onClick={swap}
                  >
                    <ArrowUpDown />
                  </IconButton>
                }
              >
                <AxisFields
                  {...axis}
                  label="Traces"
                  use="traces"
                  axis={sweep.traces ?? null}
                  stepBefore={stepBeforeSwap(sweep.traces, memory)}
                  values={isFresh ? setup.traces?.values : undefined}
                  onChange={change && ((traces) => change({ traces }))}
                />
                {isFresh && !isStuck && setup.x && (
                  <p className="pt-1.5 text-xs text-muted-foreground">
                    {sizeOf(
                      setup.x.values.length,
                      setup.traces?.values.length ?? 1
                    )}
                  </p>
                )}
              </PanelSection>
            </>
          )}
          {(isStuck || problems.length > 0) && (
            <div className="border-b px-3.5 py-2 text-[13px]">
              <Choice pending={pending} draft={draft} />
              {!isStuck &&
                problems.map((problem) => (
                  <p key={problem} className="text-destructive">
                    {problem}
                  </p>
                ))}
            </div>
          )}
          {bench && (
            <>
              <SourcesSection {...bench} />
              {bench.bench.trimmers.length > 0 && (
                <TrimmersSection {...bench} />
              )}
              <TemperatureSection {...bench} />
              <ModelsSection {...bench} />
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
      }
    >
      <RunButton
        progress={run.progress}
        canRun={canRun}
        onRun={() => run.start(version!, changes)}
        onCancel={run.cancel}
      />
      <SweepChart
        project={project}
        channels={sweep?.channels ?? noChannels}
        readings={setup?.readings ?? []}
        result={result}
        isOld={isOld}
        isRunning={run.progress !== null}
        errors={[error?.message, run.error].filter((text) => text != null)}
        onChannels={change && ((channels) => change({ channels }))}
      />
    </ProjectLayout>
  )
}

const sizeOf = (points: number, traces: number) =>
  traces > 1
    ? `${points} points × ${traces} traces = ${points * traces} simulations`
    : `${points} simulations`
