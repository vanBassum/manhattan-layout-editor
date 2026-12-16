import { useMutation, useQueryClient } from "@tanstack/react-query"

import { useApi } from "@/api/ApiContext"
import { unwrap } from "@/api/client"
import { historyKey } from "@/api/queryClient"

/** Makes an old version the current one again, as a new version. What is not saved stays on top of it. */
export function useRestore(projectId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ number, version }: { number: number; version: number }) =>
      unwrap(
        api.POST("/api/projects/{id}/versions/{number}/restore", {
          params: { path: { id: projectId, number } },
          body: { version },
        })
      ),
    // Also after a refusal: then there is something newer to see.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: historyKey(projectId) }),
  })
}
