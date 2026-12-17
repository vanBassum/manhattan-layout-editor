import { Plus, X } from "lucide-react"

import { colorOf } from "@/chart/palette"
import { HelpHint } from "@/components/HelpHint"
import { SelectMenu } from "@/components/SelectMenu"
import { Button } from "@/components/ui/button"
import type { ShownChannel } from "@/viewer/simulation/channels/channelChart"
import { measurementsHelp } from "@/viewer/simulation/help"
import {
  describeMeasurement,
  measurementKinds,
  nameOf,
  type ChosenMeasurement,
  type MeasurementName,
} from "@/viewer/simulation/transient/measurements"
import type { TransientCurve } from "@/viewer/simulation/transient/transient"

interface Props {
  chosen: ChosenMeasurement[]
  channels: ShownChannel[]
  /** Of a reading, one for every trace that is in sight. None as long as they cannot be read. */
  curvesOf: (reading: string) => (TransientCurve | undefined)[]
  isDark: boolean
  onChange: (chosen: ChosenMeasurement[]) => void
}

/** What is measured of the curves, whatever part of them is in sight. */
export function MeasurementBar({
  chosen,
  channels,
  curvesOf,
  isDark,
  onChange,
}: Props) {
  const isChosen = (reading: string, kind: string) =>
    chosen.some((each) => each.reading === reading && each.kind === kind)
  const free = channels.flatMap(({ key, title }, k) =>
    Object.entries(measurementKinds)
      .filter(([kind]) => !isChosen(key, kind))
      .map(([kind, { title: name }]) => ({
        value: `${k} ${kind}`,
        name,
        group: `CH${k + 1} ${title}`,
      }))
  )
  return (
    <section
      aria-label="Measurements"
      className="flex shrink-0 items-center gap-2 border-t px-3 py-1 text-[13px]"
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-5 gap-y-0.5">
        {channels.map(({ key, unit = "", look }, k) => {
          const own = chosen.filter(({ reading }) => reading === key)
          return (
            own.length > 0 && (
              <div key={key} className="flex flex-wrap items-center gap-x-4">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: colorOf(look.hue, isDark) }}
                  />
                  CH{k + 1}
                </span>
                {own.map(({ kind }) => {
                  const { text, precise } = describeMeasurement(
                    kind,
                    curvesOf(key),
                    unit
                  )
                  const name = nameOf(kind, unit)
                  return (
                    <span
                      key={kind}
                      className="group inline-flex min-h-7 items-center gap-1.5"
                      title={`${measurementKinds[kind].title}: ${precise}`}
                    >
                      <span className="text-muted-foreground">{name}</span>
                      <span className="font-medium tabular-nums">{text}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${name} of CH${k + 1}`}
                        className="rounded text-muted-foreground opacity-0 outline-none group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/50 [@media(hover:none)]:opacity-60"
                        onClick={() =>
                          onChange(
                            chosen.filter(
                              (each) =>
                                each.reading !== key || each.kind !== kind
                            )
                          )
                        }
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  )
                })}
              </div>
            )
          )
        })}
        <SelectMenu
          label="Add a measurement"
          value={null}
          options={free}
          trigger={
            <Button variant="ghost" size="icon-sm" title="Add a measurement">
              <Plus />
            </Button>
          }
          onChange={(next) => {
            const [k, kind] = next.split(" ")
            onChange([
              ...chosen,
              {
                reading: channels[Number(k)].key,
                kind: kind as MeasurementName,
              },
            ])
          }}
        />
      </div>
      <HelpHint {...measurementsHelp} />
    </section>
  )
}
