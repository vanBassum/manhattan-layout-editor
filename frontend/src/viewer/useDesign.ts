import { useQuery } from "@tanstack/react-query"

import { useApi } from "@/api/ApiContext"
import { unwrap, type ApiClient } from "@/api/client"
import { historyKey } from "@/api/queryClient"
import { designOfBoard, designOfSchematic, type Side } from "@/viewer/design"

/** The versions of a project, and which one it is at. Read again whenever the project changes. */
export function useHistory(projectId: string) {
  const api = useApi()
  return useQuery({
    queryKey: historyKey(projectId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET("/api/projects/{id}/versions", {
          params: { path: { id: projectId } },
          signal,
        })
      ),
  })
}

/**
 * One version of a design. A version never changes, so it is read once. The last one stays in sight until another
 * one is there.
 */
export function useDesign(
  projectId: string,
  side: Side,
  version: number | undefined
) {
  const api = useApi()
  return useQuery({
    queryKey: ["design", projectId, side, version],
    queryFn: ({ signal }) => readDesign(api, projectId, side, version!, signal),
    enabled: version !== undefined,
    staleTime: Infinity,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === projectId && query.queryKey[2] === side
        ? previous
        : undefined,
  })
}

async function readDesign(
  api: ApiClient,
  id: string,
  side: Side,
  version: number,
  signal: AbortSignal
) {
  const request = { params: { path: { id }, query: { version } }, signal }
  return side === "schematic"
    ? designOfSchematic(
        ...(await Promise.all([
          unwrap(api.GET("/api/projects/{id}/schematic", request)),
          unwrap(api.GET("/api/projects/{id}/schematic/drawing", request)),
        ]))
      )
    : designOfBoard(
        ...(await Promise.all([
          unwrap(api.GET("/api/projects/{id}/board", request)),
          unwrap(api.GET("/api/projects/{id}/board/drawing", request)),
        ]))
      )
}
