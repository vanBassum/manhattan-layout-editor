import { useMutation, useQueryClient } from "@tanstack/react-query"

import { useApi } from "@/api/ApiContext"
import { unwrap } from "@/api/client"
import { historyKey } from "@/api/queryClient"
import { afterSave } from "@/drafts/draft"
import { useDraftStore } from "@/drafts/DraftContext"
import { isBlocked, reviewChanges, type Pending } from "@/drafts/useDraft"
import { summaryOf } from "@/viewer/edits"
import { historyQuery } from "@/viewer/useDesign"

/**
 * Saves everything that is not saved of a project, as one version. As long as somebody has to choose first, nothing is
 * saved: then the answer is what there is to choose about.
 */
export function useSave(projectId: string) {
  const api = useApi()
  const store = useDraftStore()
  const queryClient = useQueryClient()
  return useMutation({
    // One after the other: the second one then finds that there is nothing left to save.
    scope: { id: `save ${projectId}` },
    mutationFn: async (): Promise<Pending[]> => {
      // With what another tab did a moment ago, and on top of what somebody else saved.
      await store.settled()
      const { version } = await queryClient.fetchQuery({
        ...historyQuery(api, projectId),
        staleTime: 0,
      })
      const changes = store.get(projectId)?.changes ?? []
      const reviewed = await reviewChanges(api, projectId, version, changes)
      const blocked = reviewed.filter(isBlocked)
      if (blocked.length > 0) {
        return blocked
      }
      const edits = reviewed
        .filter(({ state }) => state === "unsaved")
        .map(({ change }) => change.edit)
      if (edits.length > 0) {
        await unwrap(
          api.POST("/api/projects/{id}/edits", {
            params: { path: { id: projectId } },
            body: { version, summary: summaryOf(edits), edits },
          })
        )
        // First the new version, so that the old one does not come in sight in between.
        await queryClient.invalidateQueries({ queryKey: historyKey(projectId) })
      }
      store.update(projectId, (draft) => afterSave(draft, changes))
      return []
    },
  })
}
