import { useQuery } from "@tanstack/react-query"

import { useApi } from "@/api/ApiContext"
import { unwrap } from "@/api/client"
import type { Change } from "@/drafts/draft"
import type { SweepResult } from "@/viewer/simulation/sweep/sweep"
import { useRun } from "@/viewer/simulation/useRun"

/** How the sweep of a version is set, with what is not saved on it, and what it would measure. */
export function useSweepSetup(
  projectId: string,
  version: number | undefined,
  changes: Change[]
) {
  const api = useApi()
  return useQuery({
    queryKey: ["sweep-setup", projectId, version, changes],
    queryFn: ({ signal }) =>
      unwrap(
        api.POST(
          "/api/projects/{id}/measurements/operating-point/sweep/setup",
          {
            params: { path: { id: projectId } },
            body: { version: version!, changes },
            signal,
          }
        )
      ),
    enabled: version !== undefined,
    staleTime: Infinity,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === projectId ? previous : undefined,
  })
}

/** Measures the sweep when somebody asks for it. */
export function useSweepRun(projectId: string) {
  const api = useApi()
  return useRun<SweepResult>("sweep", projectId, (version, changes, signal) =>
    unwrap(
      api.POST("/api/projects/{id}/measurements/operating-point/sweep", {
        params: { path: { id: projectId } },
        body: { version, changes },
        signal,
        parseAs: "stream",
      })
    )
  )
}
