import { useApi } from "@/api/ApiContext"
import { unwrap, type Schemas } from "@/api/client"
import {
  hasAll,
  type TransientData,
  type TransientResult,
} from "@/viewer/simulation/transient/transient"
import { useDetail } from "@/viewer/simulation/transient/useDetail"
import { useAnalysisState } from "@/viewer/simulation/useAnalysisState"
import type { Project } from "@/viewer/useProject"

type Channel = Schemas["ChannelData"]

/** How a project is measured over the time, what was measured, and whether that still counts. */
export function useTransientState(project: Project, isInUse: boolean) {
  const { id } = project
  const api = useApi()
  const { settings, ...state } = useAnalysisState(project, isInUse, {
    kind: "transient",
    askSetup: (version, changes, signal) =>
      unwrap(
        api.POST("/api/projects/{id}/measurements/transient/setup", {
          params: { path: { id } },
          body: { version, changes },
          signal,
        })
      ),
    measure: (version, changes, signal) =>
      unwrap(
        api.POST("/api/projects/{id}/measurements/transient", {
          params: { path: { id } },
          body: { version, changes },
          signal,
          parseAs: "stream",
        })
      ),
    settingsOf: (setup) => setup.transient,
    settingsEdit: {
      make: (transient: TransientData | null) => ({
        type: "set_transient",
        transient,
      }),
      read: (edit) => (edit.type === "set_transient" ? edit.transient : null),
    },
    channelsEdit: {
      make: (channels: Channel[] | null) => ({
        type: "set_transient_channels",
        channels,
      }),
      read: (edit) =>
        edit.type === "set_transient_channels" ? edit.channels : null,
    },
    keyOf: ({ reading }) => reading,
    hasAll: (result: TransientResult, channels) => hasAll(result, channels),
  })

  return {
    ...state,
    transient: settings,
    /** More steps of what is in sight. */
    detail: useDetail(
      project,
      state.standing === "current" ? state.run.result : null
    ),
  }
}

export type TransientState = ReturnType<typeof useTransientState>
