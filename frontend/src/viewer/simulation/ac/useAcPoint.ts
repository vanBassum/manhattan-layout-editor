import { useQuery } from "@tanstack/react-query"

import { useApi } from "@/api/ApiContext"
import { unwrap, type Schemas } from "@/api/client"
import type { Change } from "@/drafts/draft"

/**
 * The small signals everywhere in the circuit, at one frequency of one trace of a result. As with an operating point, the
 * last one stays as a placeholder until the new one is there, and its readings are not shown.
 */
export function useAcPoint(
  projectId: string,
  version: number | undefined,
  changes: Change[],
  /** Null when no point is looked at. */
  at: Schemas["AcPoint"] | null,
  isEnabled: boolean
) {
  const api = useApi()
  return useQuery({
    queryKey: ["ac-point", projectId, version, changes, at],
    queryFn: ({ signal }) =>
      unwrap(
        api.POST("/api/projects/{id}/measurements/ac/point", {
          params: { path: { id: projectId } },
          body: { version: version!, changes, at: at! },
          signal,
        })
      ),
    enabled: isEnabled && at !== null && version !== undefined,
    staleTime: Infinity,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === projectId ? previous : undefined,
  })
}
