import type { ReactNode } from "react"

/**
 * Lies over a setting as long as something else sets it, and says what. The setting keeps its own value under it, which
 * counts again afterwards. Any setting can be in it: a field, a slider, or several together.
 */
export function Overridden({
  by,
  children,
}: {
  /** Such as "Set by the sweep". Null when the setting counts. */
  by: string | null
  children: ReactNode
}) {
  return (
    <div className="relative">
      <div
        inert={by !== null}
        className={by === null ? undefined : "opacity-15"}
      >
        {children}
      </div>
      {by !== null && (
        <p className="absolute inset-0 grid place-items-center rounded-md border border-dashed border-input bg-muted/60 text-muted-foreground">
          {by}
        </p>
      )}
    </div>
  )
}
