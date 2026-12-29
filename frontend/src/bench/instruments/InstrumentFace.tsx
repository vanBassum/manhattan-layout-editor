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

/**
 * The face of every instrument: what it reads at the top, large and side by side; below it the settings, each with
 * its name on the left (a `Field`); and at the bottom, apart, where it is connected. When the panel is small, the
 * settings go first; what it reads and where it is connected stay.
 */
export function InstrumentFace({
  readings,
  terminals,
  children,
}: {
  readings: Reading[]
  /** Where it is connected: a `Field` with a `TerminalPair`. Left out for what is not connected. */
  terminals?: ReactNode
  /** The settings: one `Field` each. */
  children?: ReactNode
}) {
  const face = useRef<HTMLDivElement>(null)
  const isCut = useIsCut(face)
  return (
    // In a narrow panel the names go, so that what they name keeps its room.
    <div
      ref={face}
      className="relative flex h-full flex-col text-sm @max-[17rem]:[&_.w-label]:hidden"
    >
      <div className="flex shrink-0 items-center border-b py-2">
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
        for one setting they all go, and without room for the terminals those go too; what it reads always stays.
      */}
      <div
        data-settings
        className="flex min-h-0 flex-1 flex-col flex-wrap content-start gap-x-6 gap-y-1 overflow-hidden px-3 py-2 empty:p-0 [&>*]:w-full [@container(max-height:141px)]:hidden"
      >
        {children}
      </div>
      {terminals && (
        <div
          data-terminals
          className="mt-auto shrink-0 border-t px-3 py-1 [@container(max-height:94px)]:hidden"
        >
          {terminals}
        </div>
      )}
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
      size="sm"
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
          className="min-w-0 flex-1 overflow-hidden"
        >
          {option.name}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Whether settings or terminals are left out, because the panel is too small for them. */
function useIsCut(face: RefObject<HTMLDivElement | null>) {
  const [isCut, setIsCut] = useState(false)
  useLayoutEffect(() => {
    const element = face.current!
    const check = () => {
      const settings = element.querySelector<HTMLElement>("[data-settings]")!
      const terminals = element.querySelector<HTMLElement>("[data-terminals]")
      const isGone = (part: HTMLElement) =>
        part.childElementCount > 0 && part.offsetParent === null
      // A setting that did not fit wrapped to a column out of sight.
      const isWrapped = [...settings.children].some(
        (setting) => (setting as HTMLElement).offsetLeft >= settings.clientWidth
      )
      setIsCut(
        isGone(settings) || (terminals && isGone(terminals)) || isWrapped
      )
    }
    check()
    const observer = new ResizeObserver(check)
    observer.observe(element)
    return () => observer.disconnect()
  }, [face])
  return isCut
}
