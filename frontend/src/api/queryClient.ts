import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query"

import { ApiError } from "@/api/client"

export function createQueryClient() {
  /** The session can end at any moment. Then nothing stays behind of what was read with it. */
  function onError(error: Error) {
    if (error instanceof ApiError && error.isSignedOut) {
      client.setQueryData(meKey, null)
      client.removeQueries({
        predicate: (query) => query.queryKey[0] !== meKey[0],
      })
    }
  }

  const client = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        // Asking again only helps when the backend could not be reached, not when it refused.
        retry: (failures, error) =>
          failures < 3 && !(error instanceof ApiError && error.isRefusal),
      },
    },
  })
  return client
}

/** Who is signed in; null when nobody is. */
export const meKey = ["me"]

export const aiConnectionsKey = ["ai-connections"]

/**
 * How long, in ms, what was just read is not read again by itself, so that a page that opens reads everything once.
 * A change that is told of is read at once.
 */
export const justRead = 3000

/** What is read from the backend and can change. The designs themselves cannot: a version stays as it is. */
export const projectsKey = ["projects"]

export const historiesKey = ["history"]

export const historyKey = (projectId: string) => [...historiesKey, projectId]
