import type { ReactNode } from "react"

/** A page with one thing to say or to ask. */
export function Notice({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted p-4">
      <title>{title}</title>
      <div className="w-full max-w-sm space-y-4 rounded-xl border bg-card p-6 text-sm">
        <h1 className="text-base font-semibold">{title}</h1>
        {children}
      </div>
    </main>
  )
}
