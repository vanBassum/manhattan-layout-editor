import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useMemo } from "react"

import { useApi } from "@/api/ApiContext"
import { useStored } from "@/settings/useStored"
import { latestOf, type CircuitEdit } from "@/viewer/edits"
import {
  measureOperatingPoint,
  operatingPointKey,
} from "@/viewer/simulation/useOperatingPoint"

interface Trial {
  isOn: boolean
  /** Every step, also the ones that a later one takes the place of, to be able to go back. */
  steps: CircuitEdit[]
}

const none: Trial = { isOn: false, steps: [] }

/**
 * Changes that are tried on a circuit and not saved. The browser remembers them. One that is not possible is refused
 * and does not come among them, just as with a change that is saved.
 */
export function useTrial(projectId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  const [trial, changeTrial] = useStored(`trial.${projectId}`, none)
  const edits = useMemo(() => latestOf(trial.steps), [trial.steps])

  const attempt = useMutation({
    mutationFn: ({
      version,
      steps,
    }: {
      version: number
      steps: CircuitEdit[]
    }) => measureOperatingPoint(api, projectId, version, latestOf(steps)),
    onSuccess: (answer, { version, steps }) => {
      queryClient.setQueryData(
        operatingPointKey(projectId, version, latestOf(steps)),
        answer
      )
      changeTrial(() => ({ isOn: true, steps }))
    },
  })

  return {
    isOn: trial.isOn,
    edits,
    last: trial.steps.at(-1),
    attempt,
    start: () => changeTrial(() => ({ isOn: true, steps: [] })),
    stop: () => changeTrial(() => none),
    /** False when it is refused; why is in the attempt. */
    add: (version: number, edit: CircuitEdit) =>
      attempt.mutateAsync({ version, steps: [...trial.steps, edit] }).then(
        () => true,
        () => false
      ),
    undo: () =>
      changeTrial(({ steps }) => ({ isOn: true, steps: steps.slice(0, -1) })),
  }
}
