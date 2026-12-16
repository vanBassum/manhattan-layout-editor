import { useQuery } from "@tanstack/react-query"

import { useApi } from "@/api/ApiContext"
import { unwrap, type ApiClient, type Schemas } from "@/api/client"
import type { CircuitEdit } from "@/viewer/edits"

export type OperatingPoint = Schemas["DrawnOperatingPoint"]

export const operatingPointKey = (
  projectId: string,
  version: number | undefined,
  tried: CircuitEdit[]
) => ["operating-point", projectId, version, tried]

export function measureOperatingPoint(
  api: ApiClient,
  projectId: string,
  version: number,
  tried: CircuitEdit[],
  signal?: AbortSignal
): Promise<OperatingPoint> {
  return unwrap(
    api.POST("/api/projects/{id}/measurements/operating-point", {
      params: { path: { id: projectId } },
      body: { version, temporary: tried },
      signal,
    })
  )
}

/**
 * The operating point of a version with what is tried on it, measured as soon as that changes. A measurement that is
 * no longer asked for is broken off, and its answer is never shown. Until the new one is there, the last one stays
 * as a placeholder: for the drawing and the bench, not for its readings.
 */
export function useOperatingPoint(
  projectId: string,
  version: number | undefined,
  tried: CircuitEdit[]
) {
  const api = useApi()
  return useQuery({
    queryKey: operatingPointKey(projectId, version, tried),
    queryFn: ({ signal }) =>
      measureOperatingPoint(api, projectId, version!, tried, signal),
    enabled: version !== undefined,
    // The same circuit gives the same answer. Only a simulator that gave none may do better the next time.
    staleTime: ({ state }) =>
      state.data?.measurement.status === "invalid" ? 0 : Infinity,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === projectId ? previous : undefined,
  })
}
