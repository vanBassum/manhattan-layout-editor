import { useMemo, useState } from "react"

import { Chart } from "@/chart/Chart"
import type { ChartView } from "@/chart/types"
import { zoomed } from "@/chart/range"
import { useIsDark } from "@/settings/useIsDark"
import { useStored } from "@/settings/useStored"
import { ErrorBar } from "@/viewer/ErrorBar"
import { VersionMessages } from "@/viewer/ProjectLayout"
import { ChannelsPanel } from "@/viewer/simulation/sweep/ChannelsPanel"
import { chartOf, sizesOf } from "@/viewer/simulation/sweep/curves"
import { useLooks } from "@/viewer/simulation/sweep/looks"
import type {
  SweepChannel,
  SweepResult,
  SweepSetup,
} from "@/viewer/simulation/sweep/sweep"
import {
  SweepToolbar,
  type ChartOptions,
} from "@/viewer/simulation/sweep/SweepToolbar"
import { TracesBar } from "@/viewer/simulation/sweep/TracesBar"
import type { Project } from "@/viewer/useProject"
import { useShortcuts } from "@/viewer/useShortcuts"

interface Props {
  project: Project
  channels: SweepChannel[]
  readings: SweepSetup["readings"]
  result: SweepResult | null
  /** Whether the result is of something else than what is set now. */
  isOld: boolean
  isRunning: boolean
  /** What went wrong. */
  errors: string[]
  onChannels: ((channels: SweepChannel[]) => void) | null
}

const defaults: ChartOptions = {
  isLogX: false,
  isLogY: false,
  hasGrid: true,
  hasPoints: false,
}

/** A view is of one range of x. With another one it means nothing. */
interface StoredView extends ChartView {
  of: string
}

const noHidden: number[] = []

/** The curves of a sweep, with its traces and channels. How it looks is remembered by the browser. */
export function SweepChart({
  project,
  channels,
  readings,
  result,
  isOld,
  isRunning,
  errors,
  onChannels,
}: Props) {
  const { id } = project
  const isDark = useIsDark()
  const { looks, changeLook, keepHues } = useLooks(id, channels)
  const [options, changeOptions] = useStored(`sweep.options.${id}`, defaults)
  const [hidden, changeHidden] = useStored(`sweep.hidden.${id}`, noHidden)
  const [stored, changeStored] = useStored<StoredView | null>(
    `sweep.view.${id}`,
    null
  )
  const [first, setFirst] = useState<string | null>(null)
  const [pointedAt, setPointedAt] = useState<number | null>(null)

  const range = result ? rangeKeyOf(result) : ""
  const view: ChartView = stored?.of === range ? stored : {}
  const changeView = (update: (view: ChartView) => ChartView) =>
    changeStored((current) => ({
      ...update(current?.of === range ? current : {}),
      of: range,
    }))

  const isLogX = options.isLogX && result !== null && result.x.values[0] > 0
  const x = useMemo(
    () =>
      result && {
        label: result.x.name,
        unit: result.x.unit,
        values: result.x.values,
        isLog: isLogX,
      },
    [result, isLogX]
  )
  const hiddenTraces = useMemo(() => new Set(hidden), [hidden])
  // New objects come with every render; only what is in them counts.
  const looksText = JSON.stringify(looks)
  const chart = useMemo(
    () =>
      result &&
      chartOf({
        result,
        channels,
        looks: JSON.parse(looksText) as typeof looks,
        hiddenTraces,
        pointedAt,
        first,
        isLog: options.isLogY,
        isDark,
      }),
    [
      result,
      channels,
      looksText,
      hiddenTraces,
      pointedAt,
      first,
      options.isLogY,
      isDark,
    ]
  )
  const hasGaps =
    options.isLogY &&
    chart?.curves.some(({ values }) =>
      values.some((value) => value !== null && value <= 0)
    )

  const fit = () => changeView(({ cursors }) => ({ cursors }))
  useShortcuts({
    undo: project.undo.take,
    redo: project.redo.take,
    escape: () => setPointedAt(null),
    fit,
  })

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 md:order-2">
      <SweepToolbar
        options={options}
        onToggle={(option) =>
          changeOptions((current) => ({
            ...current,
            [option]: !current[option],
          }))
        }
        onFit={fit}
        onZoom={(factor) =>
          x &&
          changeView((current) => ({
            ...current,
            x: zoomed(
              current.x ?? [x.values[0], x.values.at(-1)!],
              0.5,
              factor,
              x.isLog
            ),
          }))
        }
        hasCursors={view.cursors !== undefined}
        onCursors={
          x &&
          (() =>
            changeView(({ cursors, ...current }) =>
              cursors
                ? current
                : {
                    ...current,
                    cursors: [
                      valueAt(x.values, 1 / 3),
                      valueAt(x.values, 2 / 3),
                    ],
                  }
            ))
        }
        undo={project.undo}
        redo={project.redo}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border bg-card">
        <VersionMessages project={project} />
        {errors.map((message) => (
          <ErrorBar key={message} message={message} />
        ))}
        {isOld && (
          <p
            role="status"
            className="shrink-0 border-b bg-muted px-3 py-1.5 text-[13px]"
          >
            The circuit or the sweep changed. Run it again to read the curves.
          </p>
        )}
        {options.isLogX && result && !isLogX && (
          <p className="shrink-0 border-b px-3 py-1.5 text-[13px] text-muted-foreground">
            {result.x.name} starts at 0 or below, so its axis cannot be
            logarithmic.
          </p>
        )}
        <div className="relative min-h-40 flex-1">
          {x && chart ? (
            <Chart
              label="Parameter sweep"
              x={x}
              scales={chart.scales}
              curves={chart.curves}
              marks={chart.marks}
              view={view}
              onViewChange={changeView}
              hasGrid={options.hasGrid}
              hasPoints={options.hasPoints}
              isOld={isOld}
            />
          ) : (
            <p className="absolute inset-0 grid place-items-center text-[13px] text-muted-foreground">
              {isRunning ? "Measuring" : "Run the sweep to see its curves."}
            </p>
          )}
        </div>
        {hasGaps && (
          <p className="shrink-0 px-3 pb-1.5 text-xs text-muted-foreground">
            Values of 0 and below have no place on a logarithmic axis: they are
            gaps.
          </p>
        )}
        {result?.traces && (
          <TracesBar
            name={result.traces.name}
            unit={result.traces.unit}
            values={result.traces.values}
            hues={looks.filter((look) => !look.isHidden).map(({ hue }) => hue)}
            hidden={hiddenTraces}
            isDark={isDark}
            onHide={(next) => changeHidden(() => next)}
            onPoint={setPointedAt}
          />
        )}
        <ChannelsPanel
          channels={channels}
          looks={looks}
          readings={readings}
          sizes={sizesOf(result, channels)}
          first={first}
          isLog={options.isLogY}
          isDark={isDark}
          onChange={
            onChannels &&
            ((next) => {
              keepHues(next)
              onChannels(next)
            })
          }
          onLook={changeLook}
          onFirst={(reading) =>
            setFirst((current) => (current === reading ? null : reading))
          }
        />
      </div>
    </main>
  )
}

const rangeKeyOf = ({ x }: SweepResult) =>
  [x.name, x.unit, x.values[0], x.values.at(-1)].join(" ")

/** The value that is this part of the way. */
const valueAt = (values: number[], part: number) =>
  values[Math.round(part * (values.length - 1))]
