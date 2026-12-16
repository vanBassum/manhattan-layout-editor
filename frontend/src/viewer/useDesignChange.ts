import { useMutation, useQueryClient } from "@tanstack/react-query"

import { useApi } from "@/api/ApiContext"
import { unwrap, type ApiClient } from "@/api/client"
import { historyKey } from "@/api/queryClient"

/** A change names the version it is based on. The backend refuses it when that is not the current one any more. */
export type DesignChange = { version: number } & (
  | { kind: "setValue"; reference: string; value: string }
  | { kind: "undo" }
  | { kind: "redo" }
  | { kind: "restore"; number: number }
)

/** Makes changes to a design, one at a time. */
export function useDesignChange(projectId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (change: DesignChange) => unwrap(send(api, projectId, change)),
    // Also after a refusal: then there is something newer to see.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: historyKey(projectId) }),
  })
}

function send(api: ApiClient, id: string, change: DesignChange) {
  const { version } = change
  const path = { id }
  switch (change.kind) {
    case "setValue": {
      const { reference, value } = change
      return api.POST("/api/projects/{id}/edits", {
        params: { path },
        body: {
          version,
          summary: value
            ? `Set ${reference} to ${value}`
            : `Clear the value of ${reference}`,
          edits: [{ type: "set_value", reference, value }],
        },
      })
    }
    case "undo":
      return api.POST("/api/projects/{id}/undo", {
        params: { path },
        body: { version },
      })
    case "redo":
      return api.POST("/api/projects/{id}/redo", {
        params: { path },
        body: { version },
      })
    case "restore":
      return api.POST("/api/projects/{id}/versions/{number}/restore", {
        params: { path: { id, number: change.number } },
        body: { version },
      })
  }
}
