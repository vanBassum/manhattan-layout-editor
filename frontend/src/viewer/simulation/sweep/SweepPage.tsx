import { Choice } from "@/drafts/Choice"
import { isBlocked } from "@/drafts/useDraft"
import { HistorySection } from "@/viewer/panel/HistorySection"
import { PanelSection } from "@/viewer/panel/PanelSection"
import { SidePanel } from "@/viewer/panel/SidePanel"
import { ProjectLayout } from "@/viewer/ProjectLayout"
import type { AnalysisPageProps } from "@/viewer/simulation/analysis"
import { ModelsSection } from "@/viewer/simulation/ModelsSection"
import { SourcesSection } from "@/viewer/simulation/SourcesSection"
import { AxisFields } from "@/viewer/simulation/sweep/AxisFields"
import { RunButton } from "@/viewer/simulation/sweep/RunButton"
import {
  sweptBy,
  type SweepChannel,
  type SweepData,
} from "@/viewer/simulation/sweep/sweep"
import { SweepChart } from "@/viewer/simulation/sweep/SweepChart"
import { SweepStatus } from "@/viewer/simulation/sweep/SweepStatus"
import { useSweepRun, useSweepSetup } from "@/viewer/simulation/sweep/useSweep"
import { TemperatureSection } from "@/viewer/simulation/TemperatureSection"
import { TrimmersSection } from "@/viewer/simulation/TrimmersSection"

const noChannels: SweepChannel[] = []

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

  const isOld =
    result !== null && (isStuck || (isFresh && setup.inputs !== result.inputs))
  const problems = !isFresh
    ? []
    : setup.problem
      ? [setup.problem]
      : setup.missing.map(({ message }) => message)
  const canRun = isFresh && !isStuck && problems.length === 0

  const axis = {
    options: setup?.options ?? [],
    isUnsaved: pending !== undefined,
  }
  const bench = setup &&
    sweep && { bench: setup.bench, draft, swept: sweptBy(sweep) }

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
              <PanelSection id="sweep.x" title="X-axis">
                <AxisFields
                  {...axis}
                  label="X-axis"
                  use="x"
                  axis={sweep.x}
                  values={isFresh ? setup.x?.values : undefined}
                  onChange={change && ((x) => x && change({ x }))}
                />
              </PanelSection>
              <PanelSection id="sweep.traces" title="Traces">
                <AxisFields
                  {...axis}
                  label="Traces"
                  use="traces"
                  axis={sweep.traces ?? null}
                  values={isFresh ? setup.traces?.values : undefined}
                  onChange={change && ((traces) => change({ traces }))}
                />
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
          <RunButton
            points={
              canRun && setup.x
                ? {
                    x: setup.x.values.length,
                    traces: setup.traces?.values.length ?? 1,
                  }
                : null
            }
            progress={run.progress}
            onRun={canRun ? () => run.start(version!, changes) : null}
            onCancel={run.cancel}
          />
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
