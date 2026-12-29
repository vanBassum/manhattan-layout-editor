import { cn } from "cn"
import { Scan } from "lucide-react"
import { useMemo, useState } from "react"

import type { Sample } from "@/bench/instruments/formula"
import { OptionInput, ReadingInput } from "@/bench/instruments/fields"
import type { Formulas } from "@/bench/instruments/formulas"
import { Setting, settingsArea } from "@/bench/instruments/InstrumentFace"
import {
  plotFormulasOf,
  plotOf,
  unitOf,
  type Plotter,
  type PlotReading,
} from "@/bench/instruments/plotters"
import { Chart } from "@/chart/Chart"
import { manyColorOf } from "@/chart/palette"
import { rangeOf } from "@/chart/range"
import { sightOf } from "@/chart/sight"
import type { ChartStyle, ChartView } from "@/chart/types"
import { IconButton } from "@/components/IconButton"
import { useIsDark } from "@/settings/useIsDark"

interface Props {
  plotter: Plotter
  /** What can be along an axis. */
  readings: PlotReading[]
  /** What was measured. */
  samples: Sample[]
  /** Null when it cannot be changed, such as on an older version. */
  onChange: ((plotter: Plotter) => void) | null
}

const everything: ChartView = {}

/**
 * What is on the panel of a plotter: the points that were measured, how many there are, and below it what is along the
 * axes. When the panel is small, the axes go first.
 */
export function PlotterPanel({ plotter, readings, samples, onChange }: Props) {
  const isDark = useIsDark()
  const { x, y, isLogX, isLogY } = plotter
  const { data, problems, leftOut, series } = useMemo(
    () => plotOf(plotter, samples, readings, (k) => manyColorOf(k, isDark)),
    [plotter, samples, readings, isDark]
  )
  const formulas = plotFormulasOf(readings, samples.at(-1))
  const style: ChartStyle = {
    isLogX,
    logScales: isLogY ? ["y"] : [],
    hasGrid: true,
    hasPoints: true,
    hasOnlyPoints: true,
  }

  // Where somebody looked means nothing on other axes.
  const axes = JSON.stringify([x, y, isLogX, isLogY])
  const [looked, setLooked] = useState({ axes, view: everything })
  const view = looked.axes === axes ? looked.view : everything
  // With some room, so that the first and the last point are not on the edge.
  const sight =
    data && sightOf(data, { x: rangeOf(data.x.values, isLogX), ...view }, style)

  return (
    <div className="flex h-full flex-col text-sm">
      <div className="relative min-h-0 flex-1">
        {data && sight ? (
          <Chart
            label={`Plot of ${plotter.name}`}
            data={data}
            sight={sight}
            onViewChange={(update) => setLooked({ axes, view: update(view) })}
            style={style}
            onStyleChange={(update) => {
              const next = update(style)
              onChange?.({
                ...plotter,
                isLogX: next.isLogX,
                isLogY: next.logScales.includes("y"),
              })
            }}
            cursors={undefined}
          />
        ) : (
          <p className="absolute inset-0 grid place-items-center p-4 text-center text-muted-foreground">
            {problems.length > 0
              ? problems.join(" ")
              : x === "" || y === ""
                ? "Choose what is along X and Y."
                : "Press Run or change a value to add a point."}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-start gap-2 px-3 text-xs leading-7 tabular-nums">
        <div className="min-w-0 flex-1">
          {series.length > 0 && (
            <ul
              aria-label={`Series of ${plotter.name}`}
              className="flex max-h-14 flex-wrap gap-x-3 overflow-y-auto"
            >
              {series.map(({ name, color }) => (
                <li key={name} className="flex items-center gap-1.5">
                  <span
                    className="size-2 rounded-full"
                    style={{ background: color }}
                  />
                  {name}
                </li>
              ))}
            </ul>
          )}
        </div>
        <output
          aria-label={`Points of ${plotter.name}`}
          className="shrink-0 text-muted-foreground"
          title={
            leftOut > 0
              ? "Without a value, or 0 and below on a logarithmic axis"
              : undefined
          }
        >
          {samples.length} {samples.length === 1 ? "point" : "points"}
          {leftOut > 0 && `, ${leftOut} not shown`}
        </output>
        <IconButton
          label="Show all points"
          disabled={view === everything}
          onClick={() => setLooked({ axes, view: everything })}
        >
          <Scan />
        </IconButton>
      </div>
      <div
        className={cn(
          settingsArea,
          "shrink-0 pt-1 [@container(max-height:240px)]:hidden"
        )}
      >
        <AxisField
          name="X"
          of={plotter.name}
          formula={x}
          isLog={isLogX}
          readings={readings}
          formulas={formulas}
          onChange={
            onChange && ((x, isLogX) => onChange({ ...plotter, x, isLogX }))
          }
        />
        <AxisField
          name="Y"
          of={plotter.name}
          formula={y}
          isLog={isLogY}
          readings={readings}
          formulas={formulas}
          onChange={
            onChange && ((y, isLogY) => onChange({ ...plotter, y, isLogY }))
          }
        />
        <Setting name="Series">
          <ReadingInput
            label={`Series of ${plotter.name}`}
            value={plotter.series}
            placeholder="None"
            unitOf={(text) => unitOf(text, readings)}
            formulas={formulas}
            onSet={onChange && ((series) => onChange({ ...plotter, series }))}
          />
        </Setting>
      </div>
    </div>
  )
}

/** What is along one axis, and how it is spread. */
function AxisField({
  name,
  of,
  formula,
  isLog,
  readings,
  formulas,
  onChange,
}: {
  name: string
  /** The name of the plotter. */
  of: string
  formula: string
  isLog: boolean
  readings: PlotReading[]
  formulas: Formulas
  onChange: ((formula: string, isLog: boolean) => void) | null
}) {
  return (
    <Setting
      name={name}
      after={
        <div className="w-20 shrink-0">
          <OptionInput<"linear" | "log">
            label={`Spacing of ${name} of ${of}`}
            value={isLog ? "log" : "linear"}
            options={[
              { value: "linear", name: "Linear" },
              { value: "log", name: "Log" },
            ]}
            onChange={
              onChange && ((spacing) => onChange(formula, spacing === "log"))
            }
          />
        </div>
      }
    >
      <ReadingInput
        label={`${name} of ${of}`}
        value={formula}
        placeholder="Such as VCE.Current / IB.Current"
        unitOf={(text) => unitOf(text, readings)}
        formulas={formulas}
        onSet={onChange && ((formula) => onChange(formula, isLog))}
      />
    </Setting>
  )
}
