import type { ReactNode } from "react"
import { useSearchParams } from "react-router"

import { leaveFor } from "@/access/leave"
import { useAiClient, useAllowAiClient, useMe } from "@/access/useAccess"
import type { Schemas } from "@/api/client"
import { Notice } from "@/components/Notice"
import { Button } from "@/components/ui/button"

/**
 * An AI assistant opens this page to ask for access (the authorization endpoint of OAuth). As long as something is wrong
 * with what it asks, the browser goes nowhere: only an address that the assistant registered is safe to go to.
 */
export function ConnectPage() {
  const [search] = useSearchParams()
  const clientId = search.get("client_id") ?? ""
  const request = {
    redirectUri: search.get("redirect_uri") ?? "",
    codeChallenge: search.get("code_challenge") ?? "",
    state: search.get("state"),
  }
  const isComplete =
    clientId !== "" &&
    request.codeChallenge !== "" &&
    search.get("response_type") === "code" &&
    search.get("code_challenge_method") === "S256"
  const { data: client, error } = useAiClient(clientId)

  if (!isComplete || error) {
    return (
      <Problem>{error?.message ?? "This request is not complete."}</Problem>
    )
  }
  if (!client) {
    return null
  }
  if (!client.redirectUris.includes(request.redirectUri)) {
    return (
      <Problem>
        {client.name} did not say that it would come from this address.
      </Problem>
    )
  }
  return <Consent clientId={clientId} name={client.name} request={request} />
}

function Problem({ children }: { children: ReactNode }) {
  return (
    <Notice title="Connecting does not work">
      <p role="alert" className="text-destructive">
        {children}
      </p>
      <p className="text-muted-foreground">
        Start again from the assistant. Nothing was allowed.
      </p>
    </Notice>
  )
}

function Consent({
  clientId,
  name,
  request,
}: {
  clientId: string
  name: string
  request: Schemas["AllowAiClientRequest"]
}) {
  const { data: me } = useMe()
  const allow = useAllowAiClient(clientId)
  const isBusy = allow.isPending || allow.isSuccess

  function deny() {
    const answer = new URL(request.redirectUri)
    answer.searchParams.set("error", "access_denied")
    if (request.state != null) {
      answer.searchParams.set("state", request.state)
    }
    leaveFor(answer.href)
  }

  return (
    <Notice title={`Connect ${name}?`}>
      <p>
        It can then see, change and delete all your projects, as {me?.email}.
        You can take that back at any time.
      </p>
      <p className="text-muted-foreground">
        Only allow this if you just asked for it yourself. You go on to{" "}
        <strong className="font-medium break-all text-foreground">
          {new URL(request.redirectUri).host}
        </strong>
        .
      </p>
      {allow.error && (
        <p role="alert" className="text-destructive">
          {allow.error.message}
        </p>
      )}
      <div className="flex gap-2">
        <Button onClick={() => allow.mutate(request)} disabled={isBusy}>
          Allow
        </Button>
        <Button variant="outline" onClick={deny} disabled={isBusy}>
          Do not allow
        </Button>
      </div>
    </Notice>
  )
}
