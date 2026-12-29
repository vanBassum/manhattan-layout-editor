import { cn } from "cn"
import { ChevronsDown } from "lucide-react"
import {
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

interface Reading {
  /** For a screen reader, such as "Voltage of V1". */
  label: string
  /** Null when nothing is measured. */
  text: string | null
}

/** Around the settings of every instrument, so that they begin and end at the same place on each panel. */
export const settingsArea =
  "flex flex-col gap-1 px-3 py-2 [&_[data-slot=input]]:bg-field [&_[data-slot=select]:not(:hover)]:bg-field"

/** A setting of an instrument: its name on the left, as wide on every panel, and the field in the rest. */
export function Setting({
  name,
  after,
  children,
}: {
  name: string
  /** What belongs to it beside the field, such as a button. */
  after?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex min-h-7 items-start gap-2 text-xs">
      <span className="setting-name w-18 shrink-0 leading-7 text-muted-foreground">
        {name}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
      {after}
    </div>
  )
}

/**
 * The face of every instrument: what it reads at the top, large and side by side; below it the settings, one
 * {@link Setting} each. When the panel is small, the last settings go first; what it reads stays.
 */
export function InstrumentFace({
  readings = [],
  children,
}: {
  /** Left out for what measures nothing. */
  readings?: Reading[]
  children?: ReactNode
}) {
  const face = useRef<HTMLDivElement>(null)
  const isCut = useIsCut(face)
  return (
    // In a narrow panel the names go, so that what they name keeps its room.
    <div
      ref={face}
      className="relative flex h-full flex-col @max-[11rem]:[&_.setting-name]:hidden"
    >
      <div className="flex shrink-0 items-center border-b py-2 empty:hidden">
        {readings.map(({ label, text }, k) => (
          <Fragment key={label}>
            {k > 0 && <div className="h-7 w-px shrink-0 bg-border" />}
            <output
              aria-label={label}
              className="min-w-0 flex-1 truncate px-2 text-center text-2xl font-semibold tabular-nums @max-[14rem]:text-lg"
            >
              {text ?? "—"}
            </output>
          </Fragment>
        ))}
      </div>
      {/*
        A setting that does not fit whole wraps to a next column, out of sight: none is ever cut in half. Without room
        for one setting they all go; what it reads always stays.
      */}
      <div
        data-settings
        className={cn(
          settingsArea,
          "min-h-0 flex-1 flex-wrap content-start gap-x-6 overflow-hidden [&>*]:w-full [@container(max-height:92px)]:hidden"
        )}
      >
        {children}
      </div>
      {isCut && (
        <span
          role="img"
          aria-label="Not everything is in view"
          title="Not everything is in view: make the panel larger"
          className="absolute right-1 bottom-0.5 text-muted-foreground"
        >
          {/* Towards the corner to drag. */}
          <ChevronsDown className="size-3.5 -rotate-45" />
        </span>
      )}
    </div>
  )
}

/** One of two or three ways, side by side: such as Voltage or Current. */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; name: string }[]
  /** Null when it cannot be changed. */
  onChange: ((value: T) => void) | null
}) {
  return (
    <ToggleGroup
      aria-label={label}
      variant="outline"
      spacing={1}
      className="w-full"
      disabled={!onChange}
      value={[value]}
      onValueChange={([next]) => {
        if (next && next !== value) onChange?.(next as T)
      }}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          className="min-w-0 flex-1 overflow-hidden px-1"
        >
          {option.name}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Whether settings are left out, because the panel is too small for them. */
function useIsCut(face: RefObject<HTMLDivElement | null>) {
  const [isCut, setIsCut] = useState(false)
  useLayoutEffect(() => {
    const element = face.current!
    const check = () => {
      const settings = element.querySelector<HTMLElement>("[data-settings]")!
      const isGone =
        settings.childElementCount > 0 && settings.offsetParent === null
      // A setting that did not fit wrapped to a column out of sight.
      const isWrapped = [...settings.children].some(
        (setting) => (setting as HTMLElement).offsetLeft >= settings.clientWidth
      )
      setIsCut(isGone || isWrapped)
    }
    check()
    const observer = new ResizeObserver(check)
    observer.observe(element)
    return () => observer.disconnect()
  }, [face])
  return isCut
}
