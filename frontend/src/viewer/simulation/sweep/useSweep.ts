import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"

import { useApi } from "@/api/ApiContext"
import { unwrap, type ApiClient, type Schemas } from "@/api/client"
import type { Change } from "@/drafts/draft"
import type { SweepResult } from "@/viewer/simulation/sweep/sweep"

/** How the sweep of a version is set, with what is not saved on it, and what it would measure. */
export function useSweepSetup(
  projectId: string,
  version: number | undefined,
  changes: Change[]
) {
  const api = useApi()
  return useQuery({
    queryKey: ["sweep-setup", projectId, version, changes],
    queryFn: ({ signal }) =>
      unwrap(
        api.POST(
          "/api/projects/{id}/measurements/operating-point/sweep/setup",
          {
            params: { path: { id: projectId } },
            body: { version: version!, changes },
            signal,
          }
        )
      ),
    enabled: version !== undefined,
    staleTime: Infinity,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === projectId ? previous : undefined,
  })
}

interface Run {
  /** Null when it does not run. */
  progress: { done: number; total: number } | null
  error: string | null
}

const idle: Run = { progress: null, error: null }

/** Measures when somebody asks for it. The last result stays, also when the page is left for a while. */
export function useSweepRun(projectId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  const [run, setRun] = useState(idle)
  const running = useRef<AbortController>(null)
  const { data: result = null } = useQuery<SweepResult | null>({
    queryKey: ["sweep-result", projectId],
    queryFn: () => null,
    enabled: false,
    staleTime: Infinity,
    gcTime: Infinity,
  })
  useEffect(() => () => running.current?.abort(), [])

  async function start(version: number, changes: Change[]) {
    running.current?.abort()
    const own = new AbortController()
    running.current = own
    setRun({ progress: { done: 0, total: 0 }, error: null })
    try {
      for await (const { done, total, result } of measure(
        api,
        projectId,
        { version, changes },
        own.signal
      )) {
        if (result) {
          queryClient.setQueryData(["sweep-result", projectId], result)
        } else if (!own.signal.aborted) {
          setRun({ progress: { done, total }, error: null })
        }
      }
      if (!own.signal.aborted) {
        setRun(idle)
      }
    } catch (problem) {
      if (!own.signal.aborted) {
        setRun({ progress: null, error: (problem as Error).message })
      }
    }
  }

  return {
    ...run,
    result,
    start: (version: number, changes: Change[]) => void start(version, changes),
    cancel: () => {
      running.current?.abort()
      setRun(idle)
    },
  }
}

/** The events of a sweep, as they come. The last one has the result. */
async function* measure(
  api: ApiClient,
  id: string,
  body: Schemas["DraftRequest"],
  signal: AbortSignal
): AsyncGenerator<Schemas["SweepProgress"]> {
  const stream = (await unwrap(
    api.POST("/api/projects/{id}/measurements/operating-point/sweep", {
      params: { path: { id } },
      body,
      signal,
      parseAs: "stream",
    })
  )) as unknown as ReadableStream<Uint8Array<ArrayBuffer>>
  const reader = stream.pipeThrough(new TextDecoderStream()).getReader()
  let isComplete = false
  let pieces: string[] = []
  for (;;) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    // An event ends with an empty line. A large one comes in many pieces, so they are only put together at its end.
    pieces.push(value)
    if (!pieces.slice(-2).join("").includes("\n\n")) {
      continue
    }
    const events = pieces.join("").split("\n\n")
    pieces = [events.pop()!]
    for (const event of events) {
      const data = event.split("\n").find((line) => line.startsWith("data: "))
      if (data) {
        const progress = JSON.parse(data.slice(6)) as Schemas["SweepProgress"]
        isComplete = progress.result !== null
        yield progress
      }
    }
  }
  if (!isComplete) {
    throw new Error("The measurement was broken off.")
  }
}
