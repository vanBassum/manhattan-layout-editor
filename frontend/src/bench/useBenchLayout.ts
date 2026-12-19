import { useCallback, useState } from "react"

import {
  findRoom,
  isFree,
  place,
  type Placement,
  type Rect,
} from "@/bench/layout"
import { startView } from "@/bench/view"
import { useStored } from "@/settings/useStored"
import type { Viewport } from "@/viewer/canvas/viewport"

/** What can stand on the bench without a place of its own yet: it gets the first free one. */
export interface Newcomer {
  id: string
  w: number
  h: number
}

/** Where each panel is: where it was put, or else its home, or else the first free place. */
function layoutOf(
  stored: Placement[],
  start: Placement[],
  newcomers: Newcomer[]
): Placement[] {
  const layout = start.map(
    (home) => stored.find(({ id }) => id === home.id) ?? home
  )
  for (const { id, ...size } of newcomers) {
    layout.push(
      stored.find((p) => p.id === id) ?? { id, ...findRoom(layout, size) }
    )
  }
  return layout
}

/**
 * Where the panels of a project's bench are, and where the bench is looked at, remembered by this browser: it says
 * nothing about the design. A panel that was never moved stands where it starts. Which one fills the bench is not
 * remembered.
 */
export function useBenchLayout(
  projectId: string,
  start: Placement[],
  newcomers: Newcomer[] = []
) {
  const [stored, change] = useStored<Placement[]>(`bench.${projectId}`, start)
  const [view, changeView] = useStored<Viewport>(
    `bench.view.${projectId}`,
    startView
  )
  const [maximizedId, setMaximizedId] = useState<string | null>(null)
  const layout = layoutOf(stored, start, newcomers)

  return {
    layout,
    view,
    changeView,
    maximizedId,
    move: useCallback(
      (id: string, to: Rect) =>
        // What is no longer on the bench is forgotten then: it comes back at a free place.
        change((now) => place(layoutOf(now, start, newcomers), id, to)),
      [change, start, newcomers]
    ),
    /** Gives a panel that is not on the bench yet its place, when that is free; else it gets the first free one. */
    put: (id: string, at: Rect) =>
      change((now) => {
        const layout = layoutOf(now, start, newcomers).filter(
          (placement) => placement.id !== id
        )
        return isFree(at, layout) ? [...layout, { id, ...at }] : layout
      }),
    /** A panel that is called otherwise now keeps its place. */
    rename: (from: string, to: string) =>
      change((now) =>
        layoutOf(now, start, newcomers).map((placement) =>
          placement.id === from ? { ...placement, id: to } : placement
        )
      ),
    toggleMaximized: (id: string) =>
      setMaximizedId((now) => (now === id ? null : id)),
  }
}
