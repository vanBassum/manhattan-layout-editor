import { keepPreviousData, useQuery } from "@tanstack/react-query"

import { useApi } from "@/api/ApiContext"
import { unwrap, type ApiClient } from "@/api/client"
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

export const measureOperatingPoint = (
  api: ApiClient,
  projectId: string,
  version: number,
  changes: Change[],
  signal: AbortSignal
) =>
  unwrap(
    api.POST("/api/projects/{id}/measurements/operating-point", {
      params: { path: { id: projectId } },
      body: { version, changes },
      signal,
    })
  )

export type OperatingPoint = Awaited<ReturnType<typeof measureOperatingPoint>>

/**
 * The circuit at rest, from the first run on: once for every change. The last measurement stays in sight until the
 * next one is there, so the readings do not flicker while somebody types.
 */
export function useOperatingPoint(
  projectId: string,
  version: number | undefined,
  changes: Change[],
  hasRun: boolean
) {
  const api = useApi()
  return useQuery({
    queryKey: ["operating-point", projectId, version, changes],
    queryFn: ({ signal }) =>
      measureOperatingPoint(api, projectId, version!, changes, signal),
    enabled: hasRun && version !== undefined,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  })
}
