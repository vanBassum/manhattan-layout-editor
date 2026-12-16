import type { ReactNode } from "react"

/** A part of the panel with a small heading. */
export function Section({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="mt-3 first:mt-0">
      <h2 className="px-1.5 pb-1 text-[0.6875rem] font-medium text-muted-foreground">
        {title}
      </h2>
      {children}
    </section>
  )
}
