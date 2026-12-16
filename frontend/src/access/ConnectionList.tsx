import { useAiConnections, useRevokeAiConnection } from "@/access/useAccess"
import { Button } from "@/components/ui/button"

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" })
const format = (date: string) => dateFormat.format(new Date(date))

export function ConnectionList() {
  const { data: connections, error } = useAiConnections()
  const revoke = useRevokeAiConnection()
  const problem = error ?? revoke.error

  if (problem) {
    return (
      <p role="alert" className="text-destructive">
        {problem.message}
      </p>
    )
  }
  if (!connections) {
    return <p className="text-muted-foreground">Loading…</p>
  }
  if (connections.length === 0) {
    return <p className="text-muted-foreground">None yet.</p>
  }
  return (
    <ul className="divide-y rounded-lg border">
      {connections.map((connection) => (
        <li key={connection.id} className="flex items-center gap-3 px-3 py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{connection.name}</p>
            <p className="text-xs text-muted-foreground">
              Since {format(connection.createdAt)}, until{" "}
              {format(connection.expiresAt)}.{" "}
              {connection.lastUsedAt
                ? `Last used ${format(connection.lastUsedAt)}.`
                : "Not used yet."}
            </p>
          </div>
          <Button
            variant="destructive"
            aria-label={`Disconnect ${connection.name}`}
            disabled={revoke.isPending}
            onClick={() => revoke.mutate(connection.id)}
          >
            Disconnect
          </Button>
        </li>
      ))}
    </ul>
  )
}
