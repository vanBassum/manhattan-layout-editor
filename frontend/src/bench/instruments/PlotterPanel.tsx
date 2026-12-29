import { Circle, List, Scan, Square, Trash2 } from "lucide-react"
import { useMemo, useState } from "react"

import type { Sample } from "@/bench/instruments/formula"
import { Choice } from "@/bench/instruments/InstrumentFace"
import {
  plotOf,
  type Plotter,
  type PlotReading,
} from "@/bench/instruments/plotters"
import { Chart } from "@/chart/Chart"
import { colorOf } from "@/chart/palette"
import { rangeOf } from "@/chart/range"
import { sightOf } from "@/chart/sight"
import type { ChartStyle, ChartView } from "@/chart/types"
import { IconButton } from "@/components/IconButton"
import { SelectMenu } from "@/components/SelectMenu"
import { Button } from "@/components/ui/button"
import { ValueField } from "@/components/ValueField"
import { useIsDark } from "@/settings/useIsDark"

interface Props {
  plotter: Plotter
  /** What can be along an axis. */
  readings: PlotReading[]
  /** What was recorded. */
  samples: Sample[]
  isRecording: boolean
  /** Whether the bench is measured now: without that there is nothing to record. */
  isRunning: boolean
  onToggleRecording: () => void
  onClear: () => void
  /** Null when it cannot be changed, such as on an older version. */
  onChange: ((plotter: Plotter) => void) | null
}

const everything: ChartView = {}

/**
 * What is on the panel of a plotter: the points that were recorded, below it what is along the axes, and at the bottom
 * the buttons to record. When the panel is small, the axes go first.
 */
export function PlotterPanel({
  plotter,
  readings,
  samples,
  isRecording,
  isRunning,
  onToggleRecording,
  onClear,
  onChange,
}: Props) {
  const isDark = useIsDark()
  const { x, y, isLogX, isLogY } = plotter
  const { data, problems, leftOut } = useMemo(
    () => plotOf(plotter, samples, readings, colorOf(0, isDark)),
    [plotter, samples, readings, isDark]
  )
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
                : !isRecording
                  ? "Record collects a point after every change."
                  : isRunning
                    ? "Nothing to plot yet."
                    : "Press Run to measure."}
          </p>
        )}
      </div>
      <div className="shrink-0 space-y-1 border-t px-3 py-2 [@container(max-height:240px)]:hidden">
        <AxisField
          name="X"
          of={plotter.name}
          formula={x}
          isLog={isLogX}
          readings={readings}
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
          onChange={
            onChange && ((y, isLogY) => onChange({ ...plotter, y, isLogY }))
          }
        />
      </div>
      <div className="flex shrink-0 items-center gap-2 border-t px-3 py-1.5">
        <Button
          variant="outline"
          aria-pressed={isRecording}
          onClick={onToggleRecording}
        >
          {isRecording ? (
            <Square className="fill-current" />
          ) : (
            <Circle className="fill-destructive text-destructive" />
          )}
          {isRecording ? "Stop" : "Record"}
        </Button>
        <Button
          variant="outline"
          disabled={samples.length === 0}
          onClick={onClear}
        >
          <Trash2 />
          Clear
        </Button>
        <output
          aria-label={`Points of ${plotter.name}`}
          className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground tabular-nums"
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
    </div>
  )
}

/** What is along one axis: a reading from the list, or a formula that is typed; and how it is spread. */
function AxisField({
  name,
  of,
  formula,
  isLog,
  readings,
  onChange,
}: {
  name: string
  /** The name of the plotter. */
  of: string
  formula: string
  isLog: boolean
  readings: PlotReading[]
  onChange: ((formula: string, isLog: boolean) => void) | null
}) {
  return (
    <div className="flex min-h-8 items-center gap-1">
      <span className="w-4 shrink-0 text-muted-foreground">{name}</span>
      <div className="min-w-0 flex-1">
        <ValueField
          label={`${name} of ${of}`}
          value={formula}
          placeholder="Such as VCE.Current / IB.Current"
          isUnsaved={false}
          onSet={onChange && ((formula) => onChange(formula, isLog))}
        />
      </div>
      <SelectMenu
        label={`Reading for ${name} of ${of}`}
        value={null}
        options={readings.map(({ name }) => ({ value: name, name }))}
        onChange={onChange && ((reading) => onChange(reading, isLog))}
        align="end"
        trigger={
          <Button
            variant="ghost"
            size="icon"
            title="Choose a reading"
            disabled={!onChange}
          >
            <List />
          </Button>
        }
      />
      <div className="w-28 shrink-0">
        <Choice<"linear" | "log">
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
    </div>
  )
}
