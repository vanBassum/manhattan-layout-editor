import { useQuery } from "@tanstack/react-query"

import { useApi } from "@/api/ApiContext"
import { unwrap, type Schemas } from "@/api/client"
import type { Change } from "@/drafts/draft"

export type OperatingPoint = Schemas["DrawnOperatingPoint"]

/**
 * The operating point of a version with what is not saved on it, measured as soon as that changes. A measurement that is
 * no longer asked for is broken off, and its answer is never shown. Until the new one is there, the last one stays
 * as a placeholder: for the drawing and the bench, not for its readings.
 */
export function useOperatingPoint(
  projectId: string,
  version: number | undefined,
  changes: Change[],
  /** A point of a sweep to look at, in place of what is on the bench. */
  at: Schemas["SweepPoint"] | null,
  isEnabled: boolean
) {
  const api = useApi()
  return useQuery({
    queryKey: ["operating-point", projectId, version, changes, at],
    queryFn: ({ signal }) =>
      unwrap(
        api.POST("/api/projects/{id}/measurements/operating-point", {
          params: { path: { id: projectId } },
          body: { version: version!, changes, at },
          signal,
        })
      ),
    enabled: isEnabled && version !== undefined,
    // The same circuit gives the same answer. Only a simulator that gave none may do better the next time.
    staleTime: ({ state }) =>
      state.data?.measurement.status === "invalid" ? 0 : Infinity,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === projectId ? previous : undefined,
  })
}
