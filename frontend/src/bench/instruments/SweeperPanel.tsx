import { Play, Square } from "lucide-react"

import { Choice } from "@/bench/instruments/InstrumentFace"
import {
  isPointCount,
  onTarget,
  problemOf,
  valuesOf,
  type Sweeper,
  type Target,
} from "@/bench/instruments/sweepers"
import { Field } from "@/components/Field"
import { NumberField } from "@/components/NumberField"
import { quantity } from "@/components/quantity"
import { series as allSeries, type SeriesId } from "@/components/series"
import { SelectMenu } from "@/components/SelectMenu"
import { Button } from "@/components/ui/button"

/** Where a sweep is: the step that is measured now, from 1. */
export interface SweepProgress {
  step: number
  steps: number
  value: number
}

interface Props {
  sweeper: Sweeper
  /** What it can change. */
  targets: Target[]
  /** Null when it does not run. */
  progress: SweepProgress | null
  /** Why its last sweep ended too early. */
  failure: string | null
  /** Another sweeper runs: there is one bench to measure. */
  isBusy: boolean
  onRun: () => void
  onStop: () => void
  /** Null when it cannot be changed, such as on an older version. */
  onChange: ((sweeper: Sweeper) => void) | null
}

/**
 * What is on the panel of a sweeper: what it changes, from where to where and in how many points; at the bottom Run,
 * and how far it is. While it runs its settings stay as they are.
 */
export function SweeperPanel({
  sweeper,
  targets,
  progress,
  failure,
  isBusy,
  onRun,
  onStop,
  onChange,
}: Props) {
  const { name, target, start, end, points, isLog, series } = sweeper
  const unit = targets.find((other) => other.name === target)?.unit ?? ""
  const problem = problemOf(sweeper, targets)
  const change =
    onChange && !progress
      ? (to: Partial<Sweeper>) => onChange({ ...sweeper, ...to })
      : null
  return (
    <div className="flex h-full flex-col text-sm">
      <div className="min-h-0 flex-1 space-y-1 overflow-hidden px-3 py-2 [@container(max-height:200px)]:hidden">
        <Field name="Target">
          <SelectMenu
            label={`Target of ${name}`}
            value={target === "" ? null : target}
            fallback={target || "Choose"}
            options={targets.map(({ name }) => ({ value: name, name }))}
            onChange={
              change && ((next) => change(onTarget(sweeper, next, targets)))
            }
          />
        </Field>
        <Field name="Start">
          <NumberField
            label={`Start of ${name}`}
            value={start}
            unit={unit}
            isUnsaved={false}
            onSet={change && ((start) => change({ start }))}
          />
        </Field>
        <Field name="End">
          <NumberField
            label={`End of ${name}`}
            value={end}
            unit={unit}
            isUnsaved={false}
            onSet={change && ((end) => change({ end }))}
          />
        </Field>
        <Field name="Spacing">
          <Choice<"linear" | "log" | "series">
            label={`Spacing of ${name}`}
            value={series ? "series" : isLog ? "log" : "linear"}
            options={[
              { value: "linear", name: "Linear" },
              { value: "log", name: "Log" },
              { value: "series", name: "Series" },
            ]}
            onChange={
              change &&
              ((spacing) =>
                change({
                  isLog: spacing === "log",
                  series: spacing === "series" ? "oneTwoFive" : null,
                }))
            }
          />
        </Field>
        {/* A series has as many points as there are between the start and the end. */}
        {series ? (
          <Field name="Series">
            <SelectMenu<SeriesId>
              label={`Series of ${name}`}
              value={series}
              options={allSeries.map(({ id, name }) => ({ value: id, name }))}
              onChange={change && ((series) => change({ series }))}
            />
          </Field>
        ) : (
          <Field name="Points">
            <NumberField
              label={`Points of ${name}`}
              value={points}
              unit=""
              isUnsaved={false}
              accepts={isPointCount}
              onSet={change && ((points) => change({ points }))}
            />
          </Field>
        )}
      </div>
      <div className="mt-auto flex shrink-0 items-center gap-2 border-t px-3 py-1.5">
        {progress ? (
          <Button
            variant="outline"
            aria-label={`Stop ${name}`}
            onClick={onStop}
          >
            <Square className="fill-current" />
            Stop
          </Button>
        ) : (
          <Button
            variant="outline"
            aria-label={`Run ${name}`}
            disabled={problem !== null || isBusy}
            onClick={onRun}
          >
            <Play />
            Run
          </Button>
        )}
        {progress ? (
          <output
            aria-label={`Progress of ${name}`}
            className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground tabular-nums"
          >
            {quantity(progress.value, unit)} · {progress.step}/{progress.steps}
          </output>
        ) : (
          <Remark
            isError={problem === null && failure !== null}
            text={
              problem ??
              failure ??
              (isBusy
                ? "Another sweeper is running."
                : series
                  ? countText(valuesOf(sweeper).length)
                  : null)
            }
          />
        )}
      </div>
    </div>
  )
}

const countText = (count: number) =>
  `${count} ${count === 1 ? "point" : "points"}`

function Remark({ text, isError }: { text: string | null; isError: boolean }) {
  return (
    <p
      role={isError ? "alert" : undefined}
      title={text ?? undefined}
      className={`line-clamp-2 min-w-0 flex-1 text-right text-xs ${isError ? "text-destructive" : "text-muted-foreground"}`}
    >
      {text}
    </p>
  )
}
