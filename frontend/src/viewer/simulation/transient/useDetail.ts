import { useQuery } from "@tanstack/react-query"
import { useMemo, useState } from "react"

import { useApi } from "@/api/ApiContext"
import { unwrap } from "@/api/client"
import type { Range } from "@/chart/range"
import {
  spanFor,
  withDetail,
  type Detail,
  type Span,
} from "@/viewer/simulation/transient/detail"
import type { TransientResult } from "@/viewer/simulation/transient/transient"
import { resultOf } from "@/viewer/simulation/useRun"
import type { Project } from "@/viewer/useProject"

/**
 * A long measurement comes as a summary. This gets every step of the part that is in sight, and only when there are too few
 * points of it.
 * @param result Of what is set now, or else null.
 */
export function useDetail(
  { id, version, changes }: Project,
  result: TransientResult | null
) {
  const api = useApi()
  const [asked, setAsked] = useState<(Span & { of: TransientResult }) | null>(
    null
  )
  const span = asked?.of === result ? asked : null

  const measure = async (
    part: Span,
    isComplete: boolean,
    signal?: AbortSignal
  ) =>
    resultOf<TransientResult>(
      await unwrap(
        api.POST("/api/projects/{id}/measurements/transient", {
          params: { path: { id } },
          body: {
            version: version!,
            changes,
            hasSpectrum: false,
            window: {
              from: part.from,
              to: part.to,
              inputs: result!.inputs,
              isComplete,
            },
          },
          signal,
          parseAs: "stream",
        })
      )
    )

  const of = result && [
    result.inputs,
    ...result.readings.map(({ reading }) => reading),
  ]
  const {
    data = null,
    isFetching,
    error,
  } = useQuery({
    queryKey: ["transient-detail", id, of, span?.from, span?.to],
    queryFn: async ({ signal }): Promise<Detail> => ({
      from: span!.from,
      to: span!.to,
      result: await measure(span!, false, signal),
    }),
    enabled: span !== null,
    staleTime: Infinity,
    // What there was stays until there is something else of the same measurement.
    placeholderData: (previous, query) =>
      JSON.stringify(query?.queryKey[2]) === JSON.stringify(of)
        ? previous
        : undefined,
  })
  const detailed = useMemo(
    () => result && withDetail(result, data),
    [result, data]
  )

  return {
    /** With every step that was asked for. */
    detailed,
    isFetching,
    error,
    /** Somebody looks at this part. */
    look: (range: Range, isShown: (trace: number) => boolean) => {
      const next = result && spanFor(result, data, range, isShown)
      if (next) {
        setAsked({ ...next, of: result })
      }
    },
    /** All of it without a summary, however long it is. */
    everyStep: async (): Promise<TransientResult> =>
      result!.curves.some(({ isSummary }) => isSummary)
        ? measure({ from: result!.time.start, to: result!.time.stop }, true)
        : result!,
  }
}
