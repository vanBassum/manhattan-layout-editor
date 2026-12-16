import { cn } from "cn"
import { useEffect, useRef, useState, type KeyboardEvent } from "react"

interface Props {
  label: string
  /** Null when it is not set. */
  percent: number | null
  onSet: ((percent: number) => void) | null
}

/** How long to wait for another key, in ms. Every change is a measurement, and often a version. */
const pause = 500

/** Turns a trimmer. It counts once it is let go. */
export function TrimmerSlider({ label, percent, onSet }: Props) {
  const [draft, setDraft] = useState({ percent, of: percent })
  if (draft.of !== percent) {
    setDraft({ percent, of: percent })
  }
  const shown = draft.percent

  const timer = useRef<number>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  function letGo() {
    window.clearTimeout(timer.current)
    if (shown !== null && shown !== percent) {
      onSet?.(shown)
    }
  }
  function onKeyUp({ key }: KeyboardEvent) {
    if (key !== "Tab") {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(letGo, pause)
    }
  }

  return (
    <input
      type="range"
      aria-label={label}
      // Not disabled: that would take the focus away at every step.
      aria-disabled={!onSet}
      min={0}
      max={100}
      step="any"
      value={shown ?? 50}
      onChange={({ target }) =>
        onSet &&
        setDraft({
          percent: Math.round(target.valueAsNumber * 10) / 10,
          of: percent,
        })
      }
      onPointerUp={letGo}
      onKeyUp={onKeyUp}
      onBlur={letGo}
      className={cn(
        "w-full min-w-0 accent-primary aria-disabled:opacity-40",
        shown === null && "opacity-60"
      )}
    />
  )
}
