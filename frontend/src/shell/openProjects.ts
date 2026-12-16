import { useCallback } from "react"

import { useProjects } from "@/projects/useProjects"
import { useStored } from "@/settings/useStored"
import { useCurrentView, views } from "@/shell/views"

const none: string[] = []

interface Visit {
  projectId: string
  view: string
}

/** The projects with a tab, in the order in which they were opened, and which of them is the active one. */
export function useOpenProjects() {
  const { data: projects } = useProjects()
  const current = useCurrentView()
  const [ids, changeIds] = useStored("open-projects", none)
  const [last, changeLast] = useStored<Visit | null>("last-visit", null)

  const visit = useCallback(
    (projectId: string, view: string) => {
      changeIds((current) =>
        current.includes(projectId) ? current : [...current, projectId]
      )
      changeLast(() => ({ projectId, view }))
    },
    [changeIds, changeLast]
  )
  const close = useCallback(
    (id: string) =>
      changeIds((current) => current.filter((open) => open !== id)),
    [changeIds]
  )

  // A project that is not there any more has no tab either.
  const tabs =
    projects &&
    ids.flatMap((id) => projects.find((project) => project.id === id) ?? [])
  const view = last?.view ?? views[0].path
  const lastTab = tabs?.find(({ id }) => id === last?.projectId) ?? tabs?.at(-1)
  return {
    /** Undefined until the projects are known. */
    tabs,
    /** Undefined as long as there is none. */
    lastAddress: lastTab && `/projects/${lastTab.id}/${view}`,
    /** The one on the screen. On a page that is not about a project, such as the settings, the last one stays active. */
    active: current ?? (lastTab && { projectId: lastTab.id, view }),
    visit,
    close,
  }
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

/** Which tab comes in view when this one closes: the next one, or else the one before it. */
export function neighbourOf<T extends { id: string }>(
  tabs: T[],
  id: string
): T | undefined {
  const index = tabs.findIndex((tab) => tab.id === id)
  return tabs[index + 1] ?? tabs[index - 1]
}
