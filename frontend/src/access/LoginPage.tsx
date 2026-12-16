import { useEffect } from "react"
import { Navigate, useSearchParams } from "react-router"

import { leaveToSignIn } from "@/access/leave"
import { useMe } from "@/access/useAccess"
import { Notice } from "@/components/Notice"
import { Button } from "@/components/ui/button"

/** What the backend can send back, in the error of the address. */
const problems: Record<string, string> = {
  not_allowed: "This account has no access to Manhattan.",
  email_unverified:
    "The e-mail address of this account is not verified, so it has no access.",
  email_in_use:
    "Another account with this e-mail address already has access to Manhattan.",
  cancelled: "Signing in was cancelled.",
  unavailable: "The sign-in service cannot be reached. Try again later.",
}

/**
 * The sign-in provider has the real login, so this page goes there at once. It only stays to say something: that it did
 * not work, or that somebody signed out. Going on then would sign them in again.
 */
export function LoginPage() {
  const { data: me, error: unreachable } = useMe()
  const [search] = useSearchParams()
  const returnTo = pageOf(search.get("returnUrl"))
  const error = search.get("error")
  const signedOut = search.has("signedOut")
  const goesOn = me === null && error === null && !signedOut

  useEffect(() => {
    if (goesOn) {
      leaveToSignIn(returnTo)
    }
  }, [goesOn, returnTo])

  if (me && !signedOut) {
    return <Navigate to={returnTo} replace />
  }
  if (error === null && !signedOut && !unreachable) {
    return null
  }
  return (
    <Notice title="Manhattan">
      {signedOut ? (
        <p>You are signed out.</p>
      ) : (
        <p role="alert" className="text-destructive">
          {problems[error ?? ""] ?? "Signing in did not work. Try again."}
        </p>
      )}
      <Button onClick={() => leaveToSignIn(returnTo)}>Sign in</Button>
    </Notice>
  )
}

/** Only a page of the viewer itself: the address can come from anywhere. */
function pageOf(returnUrl: string | null) {
  const url = new URL(returnUrl ?? "/", window.location.origin)
  return url.origin === window.location.origin && url.pathname !== "/login"
    ? url.pathname + url.search
    : "/"
}
