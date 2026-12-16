import { Navigate, Outlet, useLocation } from "react-router"

import { signedOutPage, useIsSigningOut, useMe } from "@/access/useAccess"
import { LiveUpdates } from "@/api/LiveUpdates"
import { Notice } from "@/components/Notice"
import { Button } from "@/components/ui/button"

/** The pages for who is signed in. Anybody else goes to the login, and comes back where they were. */
export function SignedIn() {
  const { data: me, error, refetch } = useMe()
  const isSigningOut = useIsSigningOut()
  const { pathname, search } = useLocation()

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
