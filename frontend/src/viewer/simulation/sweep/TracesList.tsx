import { cn } from "cn"
import { List, TriangleAlert } from "lucide-react"
import type { ReactNode } from "react"

import type { Floating } from "@/chart/ChartPanel"
import { shadeOf } from "@/chart/palette"
import { rowOf } from "@/viewer/simulation/channels/channelChart"
import { Button } from "@/components/ui/button"

interface Props {
  name: string
  unit: string
  values: number[]
  /** Of the channels that are shown. */
  hues: number[]
  hidden: ReadonlySet<number>
  /** Why a trace has no curves, by its value. */
  failed?: ReadonlyMap<number, string>
  isDark: boolean
  onHide: (hidden: number[]) => void
  /** Null when the mouse is on none. */
  onPoint: (value: number | null) => void
}

const noneFailed: ReadonlyMap<number, string> = new Map()

/** The traces that failed, by their value, from what the simulation says of them. */
export const failedTraces = (
  failed: { trace: number; reason: string }[],
  values: number[]
): ReadonlyMap<number, string> =>
  new Map(failed.map(({ trace, reason }) => [values[trace], reason]))

/** Every value of the second parameter, to show or hide the curves that go with it. */
export function TracesList({
  name,
  unit,
  values,
  hues,
  hidden,
  failed = noneFailed,
  isDark,
  onHide,
  onPoint,
}: Props) {
  return (
    <div>
      <div className="flex items-center gap-1 pb-1">
        <h3 className="flex-1 font-semibold">{name}</h3>
        <Button size="sm" variant="outline" onClick={() => onHide([])}>
          All
        </Button>
        <Button size="sm" variant="outline" onClick={() => onHide(values)}>
          None
        </Button>
      </div>
      <div className="flex flex-col">
        {values.map((value, index) => {
          const isShown = !hidden.has(value)
          const reason = failed.get(value)
          return (
            <label
              key={value}
              title={reason}
              className={cn(
                "flex min-h-6 shrink-0 cursor-pointer items-center gap-2 rounded hover:bg-muted",
                reason !== undefined && "text-muted-foreground"
              )}
              onPointerEnter={() => onPoint(isShown ? value : null)}
              onPointerLeave={() => onPoint(null)}
            >
              <input
                type="checkbox"
                checked={isShown}
                onChange={() => {
                  onPoint(null)
                  onHide(
                    isShown
                      ? [...hidden, value]
                      : [...hidden].filter((other) => other !== value)
                  )
                }}
                className="size-4 accent-primary"
              />
              <span className="flex-1 tabular-nums">{rowOf(value, unit)}</span>
              {reason !== undefined && (
                <TriangleAlert
                  aria-label={`Failed: ${reason}`}
                  className="size-3.5 text-warning"
                />
              )}
              <span className="flex gap-0.5">
                {hues.map((hue, k) => (
                  <span
                    key={k}
                    className="h-[3px] w-4 rounded-full"
                    style={{
                      backgroundColor: shadeOf(
                        hue,
                        index,
                        values.length,
                        isDark
                      ),
                    }}
                  />
                ))}
              </span>
            </label>
          )
        })}
      </div>
    </div>
  )
}

/** The traces as a window over the graph, when there are several. */
export const legendOf = (list: ReactNode): Floating[] =>
  list
    ? [
        {
          title: "Legend",
          icon: <List />,
          corner: "top-left",
          isResizable: true,
          isShownAtFirst: true,
          content: list,
        },
      ]
    : []
