import { QueryClient } from "@tanstack/react-query"

import { ApiError } from "@/api/client"

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Asking again only helps when the backend could not be reached, not when it refused.
        retry: (failures, error) =>
          failures < 3 && !(error instanceof ApiError && error.isRefusal),
      },
    },
  })
}

/** What is read from the backend and can change. The designs themselves cannot: a version stays as it is. */
export const projectsKey = ["projects"]

export const historiesKey = ["history"]

export const historyKey = (projectId: string) => [...historiesKey, projectId]
