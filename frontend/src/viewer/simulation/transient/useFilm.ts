import { useQuery } from "@tanstack/react-query"
import { useMemo, useState } from "react"

import { useApi } from "@/api/ApiContext"
import { unwrap } from "@/api/client"
import type { Range } from "@/chart/range"
import { frameAt, frameOf } from "@/viewer/simulation/transient/film"
import type { TransientResult } from "@/viewer/simulation/transient/transient"
import type { Project } from "@/viewer/useProject"

/** A moment that somebody picked on a curve. */
export interface Moment {
  /** The curve that it was picked on. */
  curve: string
  seconds: number
  trace: number
  /** What was in sight then: the moments around it are from there. */
  sight: Range
}

/**
 * One moment of a result in the whole circuit, with others around it. They all come at once, so going through them is not
 * a new measurement.
 * @param result Of what is set now, or else null.
 */
export function useFilm(
  { id, version, changes }: Project,
  result: TransientResult | null,
  isEnabled: boolean
) {
  const api = useApi()
  const [picked, setPicked] = useState<
    (Moment & { inputs: string; shown: number }) | null
  >(null)
  const moment = result && picked?.inputs === result.inputs ? picked : null
  const at = moment &&
    result && {
      seconds: moment.seconds,
      trace: result.traces?.values[moment.trace] ?? null,
      from: Math.max(moment.sight[0], result.time.start),
      to: Math.min(moment.sight[1], result.time.stop),
      inputs: result.inputs,
    }
  const query = useQuery({
    queryKey: ["transient-film", id, version, changes, at],
    queryFn: ({ signal }) =>
      unwrap(
        api.POST("/api/projects/{id}/measurements/transient/point", {
          params: { path: { id } },
          body: { version: version!, changes, at: at! },
          signal,
        })
      ),
    enabled: isEnabled && at !== null && version !== undefined,
    staleTime: Infinity,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === id ? previous : undefined,
  })
  const film = moment && !query.isPlaceholderData ? (query.data ?? null) : null
  const index = film && moment ? frameAt(film, moment.shown) : 0
  const frame = useMemo(() => film && frameOf(film, index), [film, index])

  return {
    query,
    /** With the moment that shows now as its seconds. */
    moment: moment && { ...moment, seconds: moment.shown },
    film,
    index,
    /** Null until it is there. */
    frame,
    pick: (next: Moment | null) =>
      setPicked(
        next &&
          result && { ...next, inputs: result.inputs, shown: next.seconds }
      ),
    show: (index: number) =>
      film &&
      setPicked(
        (current) => current && { ...current, shown: film.seconds[index] }
      ),
  }
}
