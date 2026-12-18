import { cn } from "cn"
import { Plus, Ruler, X } from "lucide-react"
import type { ReactElement } from "react"

import type { Floating } from "@/chart/ChartPanel"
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
  /** Null as long as there are no curves to measure. */
  isMeasurable: boolean
  onChange: (chosen: Chosen<TKind>[]) => void
}

/**
 * What is measured of the curves, whatever part of them is in sight: a window over the graph, with a list for every
 * channel. More can be added in its bar.
 */
export function measurementsPanel<TKind extends string>(
  list: ReactElement<Props<TKind>>
): Floating {
  const { props } = list
  return {
    title: "Measurements",
    icon: <Ruler />,
    corner: "top-right",
    isShownAtFirst: true,
    actions: (
      <>
        <AddMeasurement {...props} />
        <HelpHint {...props.help} />
      </>
    ),
    content: props.isMeasurable ? list : null,
  }
}

function AddMeasurement<TKind extends string>({
  kinds,
  chosen,
  channels,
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
    <SelectMenu
      label="Add a measurement"
      value={null}
      options={free}
      trigger={
        <Button
          variant="ghost"
          size="icon-xs"
          title="Add a measurement"
          className="text-muted-foreground"
        >
          <Plus />
        </Button>
      }
      onChange={(next) => {
        const [k, kind] = next.split(" ")
        onChange([
          ...chosen,
          { reading: channels[Number(k)].key, kind: kind as TKind },
        ])
      }}
    />
  )
}

export function Measurements<TKind extends string>({
  kinds,
  chosen,
  channels,
  describe,
  isDark,
  isProminent = false,
  onChange,
}: Props<TKind>) {
  const lists = channels
    .map((channel, k) => ({
      ...channel,
      number: k + 1,
      own: chosen.filter(({ reading }) => reading === channel.key),
    }))
    .filter(({ own }) => own.length > 0)
  if (lists.length === 0) {
    return <p className="text-muted-foreground">Add one with +.</p>
  }
  return (
    <div className="space-y-1.5">
      {lists.map(({ key, look, number, own }) => (
        <div key={key}>
          <p className="flex items-center gap-1.5 font-semibold">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: colorOf(look.hue, isDark) }}
            />
            CH{number}
          </p>
          <dl>
            {own.map(({ kind }) => {
              const { name, text, precise, isWarned } = describe(kind, key)
              return (
                <div
                  key={kind}
                  className="group flex min-h-5.5 items-center gap-3 pl-3.5"
                  title={`${kinds[kind].title}: ${precise}`}
                >
                  <dt className="flex-1 text-muted-foreground">{name}</dt>
                  <dd
                    className={cn(
                      "font-medium tabular-nums",
                      isProminent &&
                        kinds[kind].isMain &&
                        "text-sm font-semibold",
                      isWarned && "text-warning"
                    )}
                  >
                    {text}
                  </dd>
                  <button
                    type="button"
                    aria-label={`Remove ${name} of CH${number}`}
                    className="rounded text-muted-foreground opacity-0 outline-none group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/50 [@media(hover:none)]:opacity-60"
                    onClick={() =>
                      onChange(
                        chosen.filter(
                          (each) => each.reading !== key || each.kind !== kind
                        )
                      )
                    }
                  >
                    <X className="size-3" />
                  </button>
                </div>
              )
            })}
          </dl>
        </div>
      ))}
    </div>
  )
}
