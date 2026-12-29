import { useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"
import { Navigate, Outlet, useLocation } from "react-router"

import { signedOutPage, useIsSigningOut, useMe } from "@/access/useAccess"
import { useApi } from "@/api/ApiContext"
import { LiveUpdates } from "@/api/LiveUpdates"
import { Notice } from "@/components/Notice"
import { Button } from "@/components/ui/button"
import { projectsQuery } from "@/projects/useProjects"
import { useLastVisit } from "@/shell/lastVisit"
import { historyQuery } from "@/viewer/useDesign"

/** The pages for who is signed in. Anybody else goes to the login, and comes back where they were. */
export function SignedIn() {
  const { data: me, error, refetch } = useMe()
  const isSigningOut = useIsSigningOut()
  const { pathname, search } = useLocation()
  useReadAhead()

  if (me) {
    return (
      <LiveUpdates>
        <Outlet />
      </LiveUpdates>
    )
  }
  // Going to the login would sign them in again.
  if (me === null && isSigningOut) {
    return <Navigate to={signedOutPage} replace />
  }
  if (me === null) {
    const returnUrl = encodeURIComponent(pathname + search)
    return <Navigate to={`/login?returnUrl=${returnUrl}`} replace />
  }
  if (error) {
    return (
      <Notice title="Manhattan">
        <p role="alert" className="text-destructive">
          {error.message}
        </p>
        <Button onClick={() => void refetch()}>Try again</Button>
      </Notice>
    )
  }
  return null
}

/** Asks at once for what every page needs, next to who is signed in. When nobody is, it is refused and forgotten. */
function useReadAhead() {
  const api = useApi()
  const queryClient = useQueryClient()
  const projectId = useLastVisit().active?.projectId
  useEffect(() => {
    void queryClient.prefetchQuery(projectsQuery(api))
    if (projectId) void queryClient.prefetchQuery(historyQuery(api, projectId))
    // Only when the page opens: from then on the pages ask themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
