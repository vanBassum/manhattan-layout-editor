import { Component, type ReactNode } from "react"

import { Button } from "@/components/ui/button"

/** Says what went wrong when a page cannot be drawn, instead of leaving it empty. */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div
        role="alert"
        className="grid h-dvh place-content-center justify-items-center gap-3 p-4 text-center text-sm"
      >
        <p className="font-medium">This page cannot be shown.</p>
        <p className="text-muted-foreground">{error.message}</p>
        <Button onClick={() => location.reload()}>Load it again</Button>
      </div>
    )
  }
}
