import { useApi } from "@/api/ApiContext"
import { unwrap } from "@/api/client"
import { useStored } from "@/settings/useStored"
import {
  hasAll,
  keyOf,
  type AcChannel,
  type AcData,
  type AcResult,
} from "@/viewer/simulation/ac/ac"
import {
  hasCutoff,
  noCutoff,
  referenceOf,
  type CutoffChoice,
} from "@/viewer/simulation/ac/cutoff"
import { useAnalysisState } from "@/viewer/simulation/useAnalysisState"
import type { Project } from "@/viewer/useProject"

/** How the frequency response of a project is set, what was measured, and whether that still counts. */
export function useAcState(project: Project, isInUse: boolean) {
  const { id } = project
  const api = useApi()
  const [cutoff, changeCutoff] = useStored(`ac.cutoff.${id}`, noCutoff)
  const reference = referenceOf(cutoff)
  const { settings, ...state } = useAnalysisState(project, isInUse, {
    kind: "ac",
    askSetup: (version, changes, signal) =>
      unwrap(
        api.POST("/api/projects/{id}/measurements/ac/setup", {
          params: { path: { id } },
          body: { version, changes },
          signal,
        })
      ),
    measure: (version, changes, signal) =>
      unwrap(
        api.POST("/api/projects/{id}/measurements/ac", {
          params: { path: { id } },
          body: { version, changes, cutoff: reference },
          signal,
          parseAs: "stream",
        })
      ),
    settingsOf: (setup) => setup.ac,
    settingsEdit: {
      make: (ac: AcData | null) => ({ type: "set_ac", ac }),
      read: (edit) => (edit.type === "set_ac" ? edit.ac : null),
    },
    channelsEdit: {
      make: (channels: AcChannel[] | null) => ({
        type: "set_ac_channels",
        channels,
      }),
      read: (edit) => (edit.type === "set_ac_channels" ? edit.channels : null),
    },
    keyOf,
    hasAll: (result: AcResult, channels) => hasAll(result, channels),
    extra: {
      wanted: () => reference,
      isIn: (result) => hasCutoff(result, reference),
    },
  })
  const { result } = state.run

  return {
    ...state,
    ac: settings,
    /** What the −3 dB points are measured from. */
    cutoff,
    changeCutoff: (update: Partial<CutoffChoice>) =>
      changeCutoff((current) => ({ ...current, ...update })),
    /** Whether the result has the −3 dB points that are asked for now. */
    hasCutoffs:
      reference !== null && result !== null && hasCutoff(result, reference),
  }
}

export type AcState = ReturnType<typeof useAcState>
