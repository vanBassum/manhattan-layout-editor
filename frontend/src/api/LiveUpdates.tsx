import { useQueryClient, type Query } from "@tanstack/react-query"
import { createContext, use, useEffect, useState, type ReactNode } from "react"

import type { Schemas } from "@/api/client"
import {
  historiesKey,
  historyKey,
  justRead,
  meKey,
  projectsKey,
} from "@/api/queryClient"
import type { paths } from "@/api/schema"

const eventsPath = "/api/events" satisfies keyof paths
const reconnectAfter = 3000

const ConnectedContext = createContext(true)

/** Reads again what changed on the backend, whoever changed it. */
export function LiveUpdates({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [connected, setConnected] = useState(true)

  useEffect(() => {
    let events: EventSource
    let retry: ReturnType<typeof setTimeout>
    let hasBeenAway = false

    function connect() {
      events = new EventSource(eventsPath)
      events.onmessage = ({ data }: MessageEvent<string>) => {
        setConnected(true)
        const { projectId } = JSON.parse(data) as Schemas["ProjectChanged"]
        // A stream starts by saying that anything can have changed. What this page is reading, or just did, is new.
        const isOpening = projectId === null && !hasBeenAway
        const predicate = (query: Query) =>
          !isOpening ||
          (query.state.data !== undefined && query.isStaleByTime(justRead))
        for (const queryKey of [
          projectsKey,
          projectId ? historyKey(projectId) : historiesKey,
        ]) {
          void queryClient.invalidateQueries({ queryKey, predicate })
        }
      }
      events.onerror = () => {
        hasBeenAway = true
        setConnected(false)
        // The browser connects again by itself, but not after an answer with an error.
        if (events.readyState === EventSource.CLOSED) {
          // It does not say which error. This finds out whether it is because the session ended.
          void queryClient.invalidateQueries({ queryKey: meKey })
          retry = setTimeout(connect, reconnectAfter)
        }
      }
    }

    connect()
    return () => {
      clearTimeout(retry)
      events.close()
    }
  }, [queryClient])

  return <ConnectedContext value={connected}>{children}</ConnectedContext>
}

/** Whether changes come in by themselves. */
export const useConnected = () => use(ConnectedContext)
