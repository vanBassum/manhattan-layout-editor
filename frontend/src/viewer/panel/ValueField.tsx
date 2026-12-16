import { Check } from "lucide-react"
import { useState, type KeyboardEvent, type SubmitEvent } from "react"

import { IconButton } from "@/components/IconButton"
import { Input } from "@/components/ui/input"

interface Props {
  label: string
  value: string
  /** Null when it cannot be changed now. */
  onSave: ((value: string) => void) | null
}

/** Enter saves, Escape gives the old value back. */
export function ValueField({ label, value, onSave }: Props) {
  const [draft, setDraft] = useState({ text: value, of: value })

  // What was typed was meant for the value it started from. Once that changes, the new value counts.
  const text = draft.of === value ? draft.text : value
  const isChanged = text.trim() !== value

  function submit(event: SubmitEvent) {
    event.preventDefault()
    if (isChanged) {
      onSave?.(text.trim())
    }
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      setDraft({ text: value, of: value })
    }
  }

  return (
    <form onSubmit={submit} className="flex gap-1 px-1">
      <Input
        aria-label={label}
        value={text}
        readOnly={!onSave}
        onChange={(event) => setDraft({ text: event.target.value, of: value })}
        onKeyDown={onKeyDown}
        className="read-only:opacity-60"
      />
      {isChanged && (
        <IconButton
          label="Save"
          hint="Save (Enter)"
          type="submit"
          disabled={!onSave}
        >
          <Check />
        </IconButton>
      )}
    </form>
  )
}
