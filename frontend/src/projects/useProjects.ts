import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { useApi } from "@/api/ApiContext"
import { unwrap } from "@/api/client"
import { projectsKey } from "@/api/queryClient"

export function useProjects() {
  const api = useApi()
  return useQuery({
    queryKey: projectsKey,
    queryFn: ({ signal }) => unwrap(api.GET("/api/projects", { signal })),
  })
}

export function useCreateProject() {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (name: string) =>
      unwrap(api.POST("/api/projects", { body: { name } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: projectsKey }),
  })
}
