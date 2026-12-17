import { shadeOf } from "@/chart/palette"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

interface Props {
  name: string
  unit: string
  values: number[]
  /** Of the channels that are shown. */
  hues: number[]
  hidden: ReadonlySet<number>
  isDark: boolean
  onHide: (hidden: number[]) => void
  /** Null when the mouse is on none. */
  onPoint: (value: number | null) => void
}

/** With more they are in a list, behind a bar with all their shades. */
const mostBeside = 8

/** Every value of the second parameter, to show or hide the curves that go with it. */
export function TracesBar({
  name,
  unit,
  values,
  hues,
  hidden,
  isDark,
  onHide,
  onPoint,
}: Props) {
  const shade = (hue: number, index: number) =>
    shadeOf(hue, index, values.length, isDark)
  const items = values.map((value, index) => (
    <TraceItem
      key={value}
      text={`${value} ${unit}`}
      shades={hues.map((hue) => shade(hue, index))}
      isShown={!hidden.has(value)}
      onPoint={(isOn) => onPoint(isOn && !hidden.has(value) ? value : null)}
      onToggle={() => {
        onPoint(null)
        onHide(
          hidden.has(value)
            ? [...hidden].filter((other) => other !== value)
            : [...hidden, value]
        )
      }}
    />
  ))
  return (
    <section
      aria-label="Traces"
      className="flex shrink-0 items-center gap-x-5 overflow-x-auto border-t px-3 py-1.5 text-[13px]"
    >
      <span className="font-semibold">{name}</span>
      {values.length <= mostBeside ? (
        items
      ) : (
        <>
          <span className="flex items-center gap-2 whitespace-nowrap text-muted-foreground tabular-nums">
            {values[0]} {unit}
            <span className="flex w-48 flex-col gap-0.5">
              {hues.map((hue, k) => (
                <span
                  key={k}
                  className="flex h-1.5 overflow-hidden rounded-full bg-muted"
                >
                  {values.map((value, index) => (
                    <span
                      key={value}
                      className="flex-1"
                      style={{
                        backgroundColor: hidden.has(value)
                          ? undefined
                          : shade(hue, index),
                      }}
                    />
                  ))}
                </span>
              ))}
            </span>
            {values.at(-1)} {unit}
          </span>
          <Popover>
            <PopoverTrigger
              render={
                <Button size="sm" variant="outline">
                  {values.filter((value) => !hidden.has(value)).length} of{" "}
                  {values.length} shown
                </Button>
              }
            />
            <PopoverContent align="start" className="w-52 gap-2">
              <div className="flex gap-1">
                <Button size="sm" variant="outline" onClick={() => onHide([])}>
                  All
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onHide(values)}
                >
                  None
                </Button>
              </div>
              <div className="flex max-h-72 flex-col overflow-y-auto">
                {items}
              </div>
            </PopoverContent>
          </Popover>
        </>
      )}
    </section>
  )
}

function TraceItem({
  text,
  shades,
  isShown,
  onPoint,
  onToggle,
}: {
  text: string
  shades: string[]
  isShown: boolean
  onPoint: (isOn: boolean) => void
  onToggle: () => void
}) {
  return (
    <label
      className="flex min-h-6 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap"
      onPointerEnter={() => onPoint(true)}
      onPointerLeave={() => onPoint(false)}
    >
      <input
        type="checkbox"
        checked={isShown}
        onChange={onToggle}
        className="size-4 accent-primary"
      />
      <span className="flex gap-0.5">
        {shades.map((shade, k) => (
          <span
            key={k}
            className="h-[3px] w-4 rounded-full"
            style={{ backgroundColor: shade }}
          />
        ))}
      </span>
      <span className="tabular-nums">{text}</span>
    </label>
  )
}
