import { queryOptions, useQuery } from "@tanstack/react-query"

import { useApi } from "@/api/ApiContext"
import { unwrap, type ApiClient, type Schemas } from "@/api/client"
import { historyKey, justRead } from "@/api/queryClient"
import type { Change } from "@/drafts/draft"
import { designOfBoard, designOfSchematic, type Side } from "@/viewer/design"

/** The versions of a project, and which one it is at. Read again whenever the project changes. */
export const historyQuery = (api: ApiClient, projectId: string) =>
  queryOptions({
    queryKey: historyKey(projectId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET("/api/projects/{id}/versions", {
          params: { path: { id: projectId } },
          signal,
        })
      ),
    staleTime: justRead,
  })

export const useHistory = (projectId: string) =>
  useQuery(historyQuery(useApi(), projectId))

/**
 * One version of a design with what is not saved on it. A version never changes, so it is read once. The last one
 * stays in sight until another one is there.
 */
export function useDesign(
  projectId: string,
  side: Side,
  version: number | undefined,
  changes: Change[]
) {
  const api = useApi()
  return useQuery({
    queryKey: ["design", projectId, side, version, changes],
    queryFn: ({ signal }) =>
      readDesign(api, projectId, side, { version: version!, changes }, signal),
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
  body: Schemas["DraftRequest"],
  signal: AbortSignal
) {
  const request = { params: { path: { id } }, body, signal }
  if (side === "schematic") {
    const { schematic, drawing } = await unwrap(
      api.POST("/api/projects/{id}/draft/schematic", request)
    )
    return designOfSchematic(schematic, drawing)
  }
  const { board, drawing } = await unwrap(
    api.POST("/api/projects/{id}/draft/board", request)
  )
  return designOfBoard(board, drawing)
}
