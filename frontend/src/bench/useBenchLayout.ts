import { useCallback, useState } from "react"

import { place, type Placement, type Rect } from "@/bench/layout"
import { useStored } from "@/settings/useStored"

/**
 * Where the panels of a project's bench are, remembered by this browser: it says nothing about the design. A panel
 * that was never moved stands where it starts. Which one fills the bench is not remembered.
 */
export function useBenchLayout(projectId: string, start: Placement[]) {
  const [stored, change] = useStored<Placement[]>(`bench.${projectId}`, start)
  const [maximizedId, setMaximizedId] = useState<string | null>(null)
  const layout = start.map(
    (home) => stored.find(({ id }) => id === home.id) ?? home
  )

  return {
    layout,
    maximizedId,
    move: useCallback(
      (id: string, to: Rect) =>
        change((now) =>
          place(
            start.map((home) => now.find((p) => p.id === home.id) ?? home),
            id,
            to
          )
        ),
      [change, start]
    ),
    toggleMaximized: (id: string) =>
      setMaximizedId((now) => (now === id ? null : id)),
  }
}
