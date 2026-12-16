import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "react-router"

import { leaveFor } from "@/access/leave"
import { useApi } from "@/api/ApiContext"
import { ApiError, unwrap, type Schemas } from "@/api/client"
import { aiConnectionsKey, meKey } from "@/api/queryClient"

/** Who is signed in; null when nobody is. */
export function useMe() {
  const api = useApi()
  return useQuery({
    queryKey: meKey,
    queryFn: async () => {
      try {
        return await unwrap(api.GET("/api/auth/me"))
      } catch (error) {
        if (error instanceof ApiError && error.isSignedOut) {
          return null
        }
        throw error
      }
    },
    staleTime: Infinity,
  })
}

export function useSignOut() {
  const api = useApi()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: () => unwrap(api.POST("/api/auth/logout")),
    onSuccess: ({ continueAt }) => {
      const signedOut = "/login?signedOut"
      // First away from the pages that need a session: they would notice that it ended, and sign in again.
      void navigate(signedOut)
      leaveFor(continueAt ?? signedOut)
    },
  })
}

export function useAiClient(id: string) {
  const api = useApi()
  return useQuery({
    queryKey: ["ai-client", id],
    queryFn: () =>
      unwrap(api.GET("/api/ai-clients/{id}", { params: { path: { id } } })),
  })
}

export function useAllowAiClient(id: string) {
  const api = useApi()
  return useMutation({
    mutationFn: (body: Schemas["AllowAiClientRequest"]) =>
      unwrap(
        api.POST("/api/ai-clients/{id}/allow", {
          params: { path: { id } },
          body,
        })
      ),
    onSuccess: ({ continueAt }) => leaveFor(continueAt),
  })
}

export function useAiConnections() {
  const api = useApi()
  return useQuery({
    queryKey: aiConnectionsKey,
    queryFn: () => unwrap(api.GET("/api/ai-connections")),
  })
}

export function useRevokeAiConnection() {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE("/api/ai-connections/{id}", { params: { path: { id } } })
      ),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: aiConnectionsKey }),
  })
}
