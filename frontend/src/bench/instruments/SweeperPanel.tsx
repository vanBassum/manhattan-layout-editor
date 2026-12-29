import { QuantityInput } from "@/bench/instruments/fields"
import type { Formulas } from "@/bench/instruments/formulas"
import {
  Choice,
  InstrumentFace,
  Setting,
} from "@/bench/instruments/InstrumentFace"
import {
  isPointCount,
  maxPoints,
  ofQuantity,
  problemOf,
  sweepQuantities,
  unitOfSweeper,
  valueNameOf,
  valuesOf,
  type Sweeper,
  type SweepQuantity,
} from "@/bench/instruments/sweepers"

import { quantity } from "@/components/quantity"
import { SelectMenu } from "@/components/SelectMenu"
import { series as allSeries, type SeriesId } from "@/components/series"

/** Where a sweep is: the step that is measured now, from 1. */
export interface SweepProgress {
  step: number
  steps: number
  value: number
}

interface Props {
  sweeper: Sweeper
  /** With the numbers that its formulas give. Null when one of them has no value. */
  now: Sweeper | null
  formulas: { start: Formulas; end: Formulas; points: Formulas }
  /** Whether a formula of another instrument names its value. */
  isUsed: boolean
  /** Null when it does not run. */
  progress: SweepProgress | null
  /** Why its last sweep ended too early. */
  failure: string | null
  /** Null when it cannot be changed, such as on an older version. */
  onChange: ((sweeper: Sweeper) => void) | null
}

/**
 * What is on the panel of a sweeper: what its value is, from where to where and in how many points; below that how far
 * it is, or why it does not run. While it runs its settings stay as they are.
 */
export function SweeperPanel({
  sweeper,
  now,
  formulas,
  isUsed,
  progress,
  failure,
  onChange,
}: Props) {
  const { name, start, end, points, isLog, series } = sweeper
  const unit = unitOfSweeper(sweeper)
  // What is wrong with a formula is told at its field.
  const problem = now && problemOf(now)
  const hint = isUsed
    ? null
    : `Use ${valueNameOf(sweeper.name)} in a field of another instrument.`
  const change =
    onChange && !progress
      ? (to: Partial<Sweeper>) => onChange({ ...sweeper, ...to })
      : null
  return (
    <InstrumentFace>
      <Setting name="Quantity">
        <SelectMenu<SweepQuantity>
          label={`Quantity of ${name}`}
          value={sweeper.quantity ?? "number"}
          options={sweepQuantities.map(({ id, name }) => ({ value: id, name }))}
          onChange={change && ((next) => change(ofQuantity(sweeper, next)))}
        />
      </Setting>
      <Setting name="Start">
        <QuantityInput
          label={`Start of ${name}`}
          value={start}
          unit={unit}
          formula={sweeper.startFormula}
          formulas={formulas.start}
          onSet={
            change && ((start, startFormula) => change({ start, startFormula }))
          }
        />
      </Setting>
      <Setting name="End">
        <QuantityInput
          label={`End of ${name}`}
          value={end}
          unit={unit}
          formula={sweeper.endFormula}
          formulas={formulas.end}
          onSet={change && ((end, endFormula) => change({ end, endFormula }))}
        />
      </Setting>
      <Setting name="Spacing">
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
      </Setting>
      {/* A series has as many points as there are between the start and the end. */}
      {series ? (
        <Setting name="Series">
          <SelectMenu<SeriesId>
            label={`Series of ${name}`}
            value={series}
            options={allSeries.map(({ id, name }) => ({ value: id, name }))}
            onChange={change && ((series) => change({ series }))}
          />
        </Setting>
      ) : (
        <Setting name="Points">
          <QuantityInput
            label={`Points of ${name}`}
            value={points}
            unit=""
            formula={sweeper.pointsFormula}
            formulas={formulas.points}
            accepts={isPointCount}
            allowed={`a whole number from 2 to ${maxPoints}`}
            onSet={
              change &&
              ((points, pointsFormula) => change({ points, pointsFormula }))
            }
          />
        </Setting>
      )}
      {progress ? (
        <output
          aria-label={`Progress of ${name}`}
          className="truncate text-right text-xs leading-7 text-muted-foreground tabular-nums"
        >
          {quantity(progress.value, unit)} · {progress.step}/{progress.steps}
        </output>
      ) : (
        <Remark
          isError={problem === null && failure !== null}
          text={
            problem ??
            failure ??
            hint ??
            (series && now ? countText(valuesOf(now).length) : null)
          }
        />
      )}
    </InstrumentFace>
  )
}

const countText = (count: number) =>
  `${count} ${count === 1 ? "point" : "points"}`

function Remark({ text, isError }: { text: string | null; isError: boolean }) {
  if (text === null) return null
  return (
    <p
      role={isError ? "alert" : undefined}
      title={text}
      className={`line-clamp-2 py-1 text-right text-xs ${isError ? "text-destructive" : "text-muted-foreground"}`}
    >
      {text}
    </p>
  )
}
