import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"

import type { Change } from "@/drafts/draft"

interface Progress<TResult> {
  done: number
  total: number
  /** Only with the last one. */
  result: TResult | null
}

interface Run {
  /** Null when it does not run. */
  progress: { done: number; total: number } | null
  error: string | null
}

const idle: Run = { progress: null, error: null }

/**
 * An analysis that takes a while, for when somebody asks for it. The last result stays, also when the page is left for a
 * while.
 * @param kind What is measured: each has a result of its own.
 * @param ask Gives the answer of the backend as a stream.
 */
export function useRun<TResult>(
  kind: string,
  projectId: string,
  ask: (
    version: number,
    changes: Change[],
    signal: AbortSignal
  ) => Promise<unknown>
) {
  const queryClient = useQueryClient()
  const [run, setRun] = useState(idle)
  const running = useRef<AbortController>(null)
  const queryKey = [`${kind}-result`, projectId]
  const { data: result = null } = useQuery<TResult | null>({
    queryKey,
    queryFn: () => null,
    enabled: false,
    staleTime: Infinity,
    gcTime: Infinity,
  })
  // How long the last result took, in seconds. It stays with the result.
  const tookKey = [`${kind}-took`, projectId]
  const { data: took = null } = useQuery<number | null>({
    queryKey: tookKey,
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
    const began = performance.now()
    try {
      const stream = (await ask(
        version,
        changes,
        own.signal
      )) as ReadableStream<Uint8Array<ArrayBuffer>>
      for await (const { done, total, result } of eventsOf<TResult>(stream)) {
        if (result) {
          queryClient.setQueryData(queryKey, result)
          queryClient.setQueryData(tookKey, (performance.now() - began) / 1000)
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
    took,
    start: (version: number, changes: Change[]) => void start(version, changes),
    cancel: () => {
      running.current?.abort()
      setRun(idle)
    },
  }
}

/** Only the result, for when there is nobody to tell how far it is. */
export async function resultOf<TResult>(stream: unknown): Promise<TResult> {
  let last: TResult | null = null
  const events = eventsOf<TResult>(
    stream as ReadableStream<Uint8Array<ArrayBuffer>>
  )
  for await (const { result } of events) {
    last = result
  }
  return last!
}

/** How far it is, as it comes. The last one has the result. */
async function* eventsOf<TResult>(
  stream: ReadableStream<Uint8Array<ArrayBuffer>>
): AsyncGenerator<Progress<TResult>> {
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
        const progress = JSON.parse(data.slice(6)) as Progress<TResult>
        isComplete = progress.result !== null
        yield progress
      }
    }
  }
  if (!isComplete) {
    throw new Error("The measurement was broken off.")
  }
}
