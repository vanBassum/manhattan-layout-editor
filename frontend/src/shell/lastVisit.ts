import { useCallback } from "react"

import { useStored } from "@/settings/useStored"
import { useCurrentView, views } from "@/shell/views"

interface Visit {
  projectId: string
  view: string
}

/**
 * The project this browser looked at last, and how. One browser tab holds one project; the start page goes on with
 * this one.
 */
export function useLastVisit() {
  const current = useCurrentView()
  const [stored, changeLast] = useStored<Visit | null>("last-visit", null)
  // A browser can remember a view that is no longer there. Its address leads to the start page, which leads back here.
  const last =
    stored && !views.some(({ path }) => path === stored.view)
      ? { ...stored, view: views[0].path }
      : stored

  const visit = useCallback(
    (projectId: string, view: string) =>
      changeLast(() => ({ projectId, view })),
    [changeLast]
  )

  const lastAddress = last && `/projects/${last.projectId}/${last.view}`
  return {
    /** Null as long as there is none. */
    lastAddress,
    /** The one on the screen. On a page that is not about a project, such as the settings, the last one stays active. */
    active: current ?? (last && { projectId: last.projectId, view: last.view }),
    visit,
  }
}
