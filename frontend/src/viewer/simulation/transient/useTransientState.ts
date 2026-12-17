import { useApi } from "@/api/ApiContext"
import { unwrap, type Schemas } from "@/api/client"
import {
  isSame,
  type SpectrumData,
} from "@/viewer/simulation/transient/spectrum/spectrum"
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
          // It comes along, so that looking at the spectrum needs no new measurement.
          body: { version, changes, hasSpectrum: true },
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
    extra: {
      wanted: (setup) => setup?.spectrum.setup,
      isIn: (result, setup) =>
        !setup ||
        (result.spectrum != null &&
          isSame(result.spectrum.setup, setup.spectrum.setup)),
    },
  })
  const { version, draft } = project
  const pending = draft?.pendingOf({ type: "set_spectrum", spectrum: null })
  const edit = pending?.change.edit
  // What somebody just chose shows at once.
  const spectrum =
    edit?.type === "set_spectrum"
      ? (edit.spectrum ?? {})
      : state.setup?.spectrum.setup

  return {
    ...state,
    transient: settings,
    /** Which part of it the spectrum is of. */
    spectrum,
    pendingSpectrum: pending,
    /** Null when that is not possible. */
    changeSpectrum:
      draft && spectrum && version !== undefined
        ? (update: Partial<SpectrumData>) =>
            draft.set(version, {
              type: "set_spectrum",
              spectrum: { ...spectrum, ...update },
            })
        : null,
    /** More steps of what is in sight. */
    detail: useDetail(
      project,
      state.standing === "current" ? state.run.result : null
    ),
  }
}

export type TransientState = ReturnType<typeof useTransientState>
