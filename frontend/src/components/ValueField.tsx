import { X } from "lucide-react"
import { useId, useState, type KeyboardEvent } from "react"

import { IconButton } from "@/components/IconButton"
import { Input } from "@/components/ui/input"

interface Props {
  label: string
  value: string
  /** What is at the right in the field, for the text that is in it now. */
  unit?: string | ((text: string) => string)
  /** What counts as long as nothing is filled in. */
  placeholder?: string
  /** Whether the value is not saved yet. */
  isUnsaved: boolean
  /** Whether this can be a value. */
  accepts?: (text: string) => boolean
  /** What is wrong with the text, also when it was not typed just now. It stands under the field. */
  problemOf?: (text: string) => string | null
  /** Null when it cannot be changed. */
  onSet: ((value: string) => void) | null
  /** Gives the value back to what is chosen by itself, which the placeholder says. Only while there is a value. */
  onClear?: () => void
}

/** Counts with Enter and when the field is left. Escape gives the old value back. */
export function ValueField({
  label,
  value,
  unit,
  placeholder,
  isUnsaved,
  accepts = () => true,
  problemOf = () => null,
  onSet,
  onClear,
}: Props) {
  const [typed, setTyped] = useState({ text: value, of: value })

  // What was typed was meant for the value it started from. Once that changes, the new value counts.
  if (typed.of !== value) {
    setTyped({ text: value, of: value })
  }
  const text = typed.text.trim()
  const isChanged = text !== value
  const isAccepted = !isChanged || accepts(text)
  const problem = problemOf(text)
  const problemId = useId()

  function leave() {
    if (isChanged && isAccepted) {
      onSet?.(text)
    }
    setTyped({ text: value, of: value })
  }
  function onKeyDown({ key, currentTarget }: KeyboardEvent<HTMLElement>) {
    if (key === "Escape") {
      setTyped({ text: value, of: value })
    } else if (key === "Enter" && isAccepted) {
      currentTarget.blur()
    }
  }

  const canClear = onClear !== undefined && value !== ""
  // Without a value, the placeholder says it all.
  const shownUnit =
    typed.text === ""
      ? ""
      : typeof unit === "function"
        ? unit(text)
        : (unit ?? "")
  const field = (
    <div className="relative">
      <Input
        aria-label={label}
        value={typed.text}
        placeholder={placeholder}
        readOnly={!onSet}
        onChange={(event) => setTyped({ text: event.target.value, of: value })}
        onKeyDown={onKeyDown}
        onBlur={leave}
        aria-invalid={!isAccepted || problem !== null}
        aria-describedby={problem === null ? undefined : problemId}
        title={isUnsaved ? "Not saved" : undefined}
        className="read-only:opacity-60"
        style={{
          paddingRight: 8 + shownUnit.length * 7 + (canClear ? 20 : 0),
        }}
      />
      <div className="absolute inset-y-0 right-1 flex items-center gap-0.5">
        {shownUnit && (
          <span className="pointer-events-none pr-1 text-xs text-muted-foreground">
            {shownUnit}
          </span>
        )}
        {canClear && (
          <IconButton
            label={`${label} by itself`}
            size="icon-xs"
            className="text-muted-foreground"
            disabled={!onSet}
            onClick={onClear}
          >
            <X />
          </IconButton>
        )}
      </div>
    </div>
  )
  return (
    <div>
      {field}
      {problem !== null && (
        <p
          id={problemId}
          role="alert"
          title={problem}
          className="mt-0.5 line-clamp-2 text-xs text-destructive"
        >
          {problem}
        </p>
      )}
    </div>
  )
}
