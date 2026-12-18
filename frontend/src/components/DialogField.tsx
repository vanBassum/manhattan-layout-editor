import type { ReactNode } from "react"

/** A field of a dialog, with its name above it: the same in every dialog. */
export function DialogField({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <label className="block">
      <span className="block pb-0.5 text-xs text-muted-foreground">
        {label}
      </span>
      {children}
    </label>
  )
}
