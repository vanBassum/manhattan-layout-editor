import { useQuery, type Query } from "@tanstack/react-query"
import { useState } from "react"

import { useApi } from "@/api/ApiContext"
import { unwrap, type Schemas } from "@/api/client"
import type { Change } from "@/drafts/draft"
import { targetOf } from "@/drafts/edits"

export type BenchSetup = Schemas["BenchView"]
export type Measurement = Schemas["DrawnOperatingPoint"]["measurement"]

/** What was there before, unless that is of another project. */
const previousOf =
  (projectId: string) =>
  <T>(previous: T | undefined, query: Query<T> | undefined) =>
    query?.queryKey[1] === projectId ? previous : undefined

/** What the design is measured with, with what is not saved on it: the supplies and what they can connect to. */
export function useBenchSetup(
  projectId: string,
  version: number | undefined,
  changes: Change[]
) {
  const api = useApi()
  return useQuery({
    queryKey: ["bench", projectId, version, changes],
    queryFn: ({ signal }) =>
      unwrap(
        api.POST("/api/projects/{id}/draft/bench", {
          params: { path: { id: projectId } },
          body: { version: version!, changes },
          signal,
        })
      ),
    enabled: version !== undefined,
    staleTime: Infinity,
    placeholderData: previousOf(projectId),
  })
}

/**
 * The circuit at rest, from the first run on. The last measurement stays in sight until the next one is there, so the
 * readings do not flicker while somebody types; its `bench` says what it was measured with.
 *
 * While a value turns, the measurement that runs is finished first, and then only the newest value is measured. So the
 * readings go along, however fast it turns, and the last value is always measured.
 */
export function useOperatingPoint(
  projectId: string,
  version: number | undefined,
  changes: Change[],
  isOn: boolean
) {
  const api = useApi()
  const wanted: Asked = { projectId, version, changes, isOn }
  const [asked, setAsked] = useState(wanted)
  const measured = useQuery({
    queryKey: [
      "operating-point",
      asked.projectId,
      asked.version,
      asked.changes,
    ],
    queryFn: ({ signal }) =>
      unwrap(
        api.POST("/api/projects/{id}/measurements/operating-point", {
          params: { path: { id: asked.projectId } },
          body: { version: asked.version!, changes: asked.changes },
          signal,
        })
      ),
    enabled: asked.isOn && asked.version !== undefined,
    staleTime: Infinity,
    placeholderData: previousOf(asked.projectId),
  })

  // One that failed and is tried again is not waited for.
  const isRunning = measured.isFetching && measured.failureCount === 0
  const isOtherValue = asked.changes !== changes
  if (!differOnlyInValues(asked, wanted) || (isOtherValue && !isRunning)) {
    setAsked(wanted)
  }
  return measured
}

interface Asked {
  projectId: string
  version: number | undefined
  changes: Change[]
  isOn: boolean
}

/** Whether the same settings are changed, if to other values. Then the instruments have the same names as well. */
function differOnlyInValues(a: Asked, b: Asked) {
  const settingsOf = ({ changes, ...rest }: Asked) =>
    JSON.stringify([
      rest,
      changes.map(({ edit }) => [edit.type, targetOf(edit)]),
    ])
  return settingsOf(a) === settingsOf(b)
}
