import type { ReactNode } from "react"

interface Props {
  title: string
  actions?: ReactNode
  children: ReactNode
}

/** A page that is not about one project. */
export function Page({ title, actions, children }: Props) {
  return (
    <main className="mx-auto max-w-2xl p-2 md:py-6">
      <title>{title}</title>
      <div className="space-y-5 rounded-lg border bg-card p-5 text-[13px]">
        <header className="flex items-center justify-between">
          <h1 className="text-base font-semibold">{title}</h1>
          {actions}
        </header>
        {children}
      </div>
    </main>
  )
}
