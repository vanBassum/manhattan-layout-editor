import { cn } from "cn"
import { Check } from "lucide-react"
import { useState, type KeyboardEvent, type SubmitEvent } from "react"

import { IconButton } from "@/components/IconButton"
import { Input } from "@/components/ui/input"
import { tried } from "@/viewer/panel/tried"

interface Props {
  label: string
  value: string
  unit?: string
  /** Whether the value is tried and not saved. */
  isTried?: boolean
  /** Whether this can be a value. */
  accepts?: (text: string) => boolean
  /** Null when it cannot be changed now. */
  onSave: ((value: string) => void) | null
}

/** Enter saves, Escape gives the old value back. */
export function ValueField({
  label,
  value,
  unit,
  isTried = false,
  accepts = () => true,
  onSave,
}: Props) {
  const [draft, setDraft] = useState({ text: value, of: value })

  // What was typed was meant for the value it started from. Once that changes, the new value counts.
  if (draft.of !== value) {
    setDraft({ text: value, of: value })
  }
  const { text } = draft
  const isChanged = text.trim() !== value
  const isAccepted = !isChanged || accepts(text.trim())

  function submit(event: SubmitEvent) {
    event.preventDefault()
    if (isChanged && isAccepted) {
      onSave?.(text.trim())
    }
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      setDraft({ text: value, of: value })
    }
  }

  return (
    <form onSubmit={submit} className="flex items-center gap-1">
      <Input
        aria-label={label}
        value={text}
        readOnly={!onSave}
        onChange={(event) => setDraft({ text: event.target.value, of: value })}
        onKeyDown={onKeyDown}
        aria-invalid={!isAccepted}
        title={isTried ? "Tried, not saved" : undefined}
        className={cn("read-only:opacity-60", isTried && tried)}
      />
      {unit && <span className="text-muted-foreground">{unit}</span>}
      {isChanged && (
        <IconButton
          label="Save"
          hint="Save (Enter)"
          type="submit"
          disabled={!onSave || !isAccepted}
        >
          <Check />
        </IconButton>
      )}
    </form>
  )
}
