import { keepPreviousData, useQuery } from "@tanstack/react-query"

import { useApi } from "@/api/ApiContext"
import { unwrap } from "@/api/client"
import type { Change } from "@/drafts/draft"

/** What the design is measured with, with what is not saved on it: the supplies and what they can connect to. */
export function useBenchSetup(
  projectId: string,
  version: number | undefined,
  changes: Change[]
) {
  const api = useApi()
  return useQuery({
    queryKey: ["bench", projectId, version, changes],
    queryFn: ({ signal }) =>
      unwrap(
        api.POST("/api/projects/{id}/draft/bench", {
          params: { path: { id: projectId } },
          body: { version: version!, changes },
          signal,
        })
      ),
    enabled: version !== undefined,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  })
}

/**
 * The circuit at rest, measured again after every change as long as it runs. The last measurement stays in sight
 * until the next one is there, so the readings do not flicker while somebody types.
 */
export function useOperatingPoint(
  projectId: string,
  version: number | undefined,
  changes: Change[],
  isRunning: boolean
) {
  const api = useApi()
  return useQuery({
    queryKey: ["operating-point", projectId, version, changes],
    queryFn: ({ signal }) =>
      unwrap(
        api.POST("/api/projects/{id}/measurements/operating-point", {
          params: { path: { id: projectId } },
          body: { version: version!, changes },
          signal,
        })
      ),
    enabled: isRunning && version !== undefined,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  })
}
