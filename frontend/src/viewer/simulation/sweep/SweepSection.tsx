import { ArrowUpDown } from "lucide-react"
import type { ReactNode } from "react"

import { HelpHint, type Help } from "@/components/HelpHint"
import { IconButton } from "@/components/IconButton"
import { Switch } from "@/components/ui/switch"
import { Choice } from "@/drafts/Choice"
import type { ProjectDraft } from "@/drafts/useDraft"
import { PanelSection } from "@/components/PanelSection"
import { sweepHelp, tracesHelp, xAxisHelp } from "@/viewer/simulation/help"
import { AxisFields } from "@/viewer/simulation/sweep/AxisFields"
import { stepBeforeSwap } from "@/viewer/simulation/sweep/sweep"
import type { SweepState } from "@/viewer/simulation/sweep/useSweepState"

interface Props {
  state: SweepState
  draft: ProjectDraft | null
  onToggle: (isEnabled: boolean) => void
}

/** Whether the analysis is repeated, and while what changes. */
export function SweepSection({ state, draft, onToggle }: Props) {
  const { setup, isFresh, sweep, change, pending, memory } = state
  if (!sweep) {
    return null
  }
  const fields = {
    options: setup?.options ?? [],
    isUnsaved: pending !== undefined,
  }
  return (
    <PanelSection
      id="sweep"
      title="Sweep"
      help={sweepHelp}
      summary={
        state.isEnabled && setup?.traces
          ? `${setup.traces.values.length} traces`
          : undefined
      }
      action={
        <Switch
          aria-label="Sweep"
          className="mr-1.5"
          checked={state.isEnabled}
          disabled={!change}
          onCheckedChange={onToggle}
        />
      }
    >
      {state.isEnabled && (
        <>
          <Axis title="X-axis" help={xAxisHelp}>
            <AxisFields
              {...fields}
              label="X-axis"
              use="x"
              axis={sweep.x}
              stepBefore={stepBeforeSwap(sweep.x, memory)}
              values={isFresh ? setup?.x?.values : undefined}
              onChange={change && ((x) => x && change({ x }))}
            />
          </Axis>
          <Axis
            title="Traces"
            help={tracesHelp}
            action={
              <IconButton
                label="Swap x-axis and traces"
                size="icon-sm"
                className="text-muted-foreground"
                disabled={!state.swap}
                onClick={() => state.swap?.()}
              >
                <ArrowUpDown />
              </IconButton>
            }
          >
            <AxisFields
              {...fields}
              label="Traces"
              use="traces"
              axis={sweep.traces ?? null}
              stepBefore={stepBeforeSwap(sweep.traces, memory)}
              values={isFresh ? setup?.traces?.values : undefined}
              onChange={change && ((traces) => change({ traces }))}
            />
          </Axis>
          <Choice pending={pending} draft={draft} />
          {!state.isStuck &&
            state.problems.map((problem) => (
              <p key={problem} className="text-destructive">
                {problem}
              </p>
            ))}
          {isFresh && !state.isStuck && setup?.x && (
            <p className="pt-1.5 text-xs text-muted-foreground">
              {sizeOf(setup.x.values.length, setup.traces?.values.length ?? 1)}
            </p>
          )}
        </>
      )}
    </PanelSection>
  )
}

function Axis({
  title,
  help,
  action,
  children,
}: {
  title: string
  help: Help
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-label={title} className="pb-1.5">
      <h4 className="flex min-h-7 items-center font-medium">
        <span className="flex-1">{title}</span>
        {action}
        <HelpHint {...help} />
      </h4>
      {children}
    </section>
  )
}

const sizeOf = (points: number, traces: number) =>
  traces > 1
    ? `${points} points × ${traces} traces = ${points * traces} simulations`
    : `${points} simulations`
