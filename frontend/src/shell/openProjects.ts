import { useCallback } from "react"

import { useStored } from "@/settings/useStored"

const none: string[] = []

/** The ids of the projects with a tab, in the order in which they were opened. */
export function useOpenProjects() {
  const [ids, change] = useStored("open-projects", none)
  const open = useCallback(
    (id: string) =>
      change((current) => (current.includes(id) ? current : [...current, id])),
    [change]
  )
  const close = useCallback(
    (id: string) => change((current) => current.filter((open) => open !== id)),
    [change]
  )
  return { ids, open, close }
}

/** The tabs there is room for, and the rest. The active one always shows; a button for the rest takes a place too. */
export function divideTabs<T extends { id: string }>(
  tabs: T[],
  activeId: string | undefined,
  room: number
): [shown: T[], rest: T[]] {
  if (tabs.length <= room) {
    return [tabs, []]
  }
  const shown = tabs.slice(0, Math.max(1, room - 1))
  const active = tabs.find(({ id }) => id === activeId)
  if (active && !shown.includes(active)) {
    shown[shown.length - 1] = active
  }
  return [shown, tabs.filter((tab) => !shown.includes(tab))]
}

/** Which project comes in view when this one closes: the next one, or else the one before it. */
export function neighbourOf(ids: string[], id: string): string | undefined {
  const index = ids.indexOf(id)
  return ids[index + 1] ?? ids[index - 1]
}
