import { useState } from "react"

interface Props {
  /** What the name is of, for a screen reader, such as "V1 · DC Source". */
  of: string
  name: string
  /** Null when it cannot be changed. */
  onRename: ((name: string) => void) | null
}

/**
 * A name in a title bar that is changed in place: click it, type, and Enter or leaving it sets it; Escape keeps the
 * old one. Pressing it does not drag the panel.
 */
export function NameField({ of, name, onRename }: Props) {
  const [typed, setTyped] = useState<string | null>(null)
  if (!onRename) return <span>{name}</span>
  if (typed === null) {
    return (
      <button
        type="button"
        title="Rename"
        aria-label={`Rename ${of}`}
        className="cursor-text rounded-sm px-0.5 hover:bg-accent"
        onPointerDown={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onClick={() => setTyped(name)}
      >
        {name}
      </button>
    )
  }
  const done = () => {
    const next = typed.trim()
    setTyped(null)
    if (next && next !== name) onRename(next)
  }
  return (
    <input
      aria-label={`Name of ${of}`}
      autoFocus
      size={Math.max(typed.length, 2)}
      className="rounded-sm bg-background px-0.5 ring-1 ring-ring outline-none"
      value={typed}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onChange={(event) => setTyped(event.target.value)}
      onBlur={done}
      onKeyDown={(event) => {
        if (event.key === "Enter") done()
        if (event.key === "Escape") setTyped(null)
      }}
    />
  )
}
