import { QueryClientProvider } from "@tanstack/react-query"
import { useState, type ReactNode } from "react"

import { ApiProvider } from "@/api/ApiContext"
import { createApiClient } from "@/api/client"
import { LiveUpdates } from "@/api/LiveUpdates"
import { createQueryClient } from "@/api/queryClient"
import { TooltipProvider } from "@/components/ui/tooltip"

/** What every part of the viewer can count on. */
export function AppProviders({ children }: { children: ReactNode }) {
  const [apiClient] = useState(createApiClient)
  const [queryClient] = useState(createQueryClient)

  return (
    <ApiProvider client={apiClient}>
      <QueryClientProvider client={queryClient}>
        <LiveUpdates>
          <TooltipProvider delay={400}>{children}</TooltipProvider>
        </LiveUpdates>
      </QueryClientProvider>
    </ApiProvider>
  )
}
