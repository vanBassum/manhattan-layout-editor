import { cn } from "cn"
import { Plus, X } from "lucide-react"

import { colorOf } from "@/chart/palette"
import { HelpHint, type Help } from "@/components/HelpHint"
import { SelectMenu } from "@/components/SelectMenu"
import { Button } from "@/components/ui/button"
import type { ShownChannel } from "@/viewer/simulation/channels/channelChart"

interface Chosen<TKind extends string> {
  reading: string
  kind: TKind
}

interface Props<TKind extends string> {
  /** Everything that can be measured, in the order of the menu. */
  kinds: Record<TKind, { title: string; isMain?: boolean }>
  help: Help
  chosen: Chosen<TKind>[]
  channels: ShownChannel[]
  /** With a dash as long as the curves cannot be read. */
  describe: (
    kind: TKind,
    reading: string
  ) => { name: string; text: string; precise: string; isWarned?: boolean }
  isDark: boolean
  /** Larger, where they are what a chart is looked at for. */
  isProminent?: boolean
  onChange: (chosen: Chosen<TKind>[]) => void
}

/** What is measured of the curves, whatever part of them is in sight. */
export function MeasurementBar<TKind extends string>({
  kinds,
  help,
  chosen,
  channels,
  describe,
  isDark,
  isProminent = false,
  onChange,
}: Props<TKind>) {
  const isChosen = (reading: string, kind: string) =>
    chosen.some((each) => each.reading === reading && each.kind === kind)
  const free = channels.flatMap(({ key, title }, k) =>
    (Object.keys(kinds) as TKind[])
      .filter((kind) => !isChosen(key, kind))
      .map((kind) => ({
        value: `${k} ${kind}`,
        name: kinds[kind].title,
        group: `CH${k + 1} ${title}`,
      }))
  )
  return (
    <section
      aria-label="Measurements"
      className={cn(
        "flex shrink-0 items-center gap-2 border-t px-3",
        isProminent ? "py-1.5 text-sm" : "py-1 text-[13px]"
      )}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-5 gap-y-0.5">
        {channels.map(({ key, look }, k) => {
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
                  const { name, text, precise, isWarned } = describe(kind, key)
                  return (
                    <span
                      key={kind}
                      className="group inline-flex min-h-7 items-center gap-1.5"
                      title={`${kinds[kind].title}: ${precise}`}
                    >
                      <span className="text-muted-foreground">{name}</span>
                      <span
                        className={cn(
                          "font-medium tabular-nums",
                          isProminent && "font-semibold",
                          isProminent && kinds[kind].isMain && "text-lg",
                          isWarned && "text-warning"
                        )}
                      >
                        {text}
                      </span>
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
                kind: kind as TKind,
              },
            ])
          }}
        />
      </div>
      <HelpHint {...help} />
    </section>
  )
}
