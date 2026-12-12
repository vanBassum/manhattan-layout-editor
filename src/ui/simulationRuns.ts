// The simulation runs the editor keeps: per project tab, the last run of each analysis and the run
// before it, so switching tabs loses nothing and a run can be laid over another to compare them.

/** One project's runs: the last of each analysis, and the one it replaced. */
export interface ProjectRuns<Analysis extends string, Run> {
  latest: Partial<Record<Analysis, Run>>
  previous: Partial<Record<Analysis, Run>>
}

/** Every project's runs, by project tab id. */
export type RunStore<Analysis extends string, Run> = Record<string, ProjectRuns<Analysis, Run>>

const NO_RUNS = { latest: {}, previous: {} }

/** The runs of `projectId`; none for a project that has not run anything. */
export const runsOf = <Analysis extends string, Run>(store: RunStore<Analysis, Run>, projectId: string): ProjectRuns<Analysis, Run> =>
  store[projectId] ?? NO_RUNS

/**
 * The store with `run` as the last run of `analysis` in `projectId`. The run it replaces becomes the
 * previous one when it is worth comparing with (`comparable`), e.g. not a failed run.
 */
export function withRun<Analysis extends string, Run>(
  store: RunStore<Analysis, Run>,
  projectId: string,
  analysis: Analysis,
  run: Run,
  comparable: (run: Run) => boolean,
): RunStore<Analysis, Run> {
  const { latest, previous } = runsOf(store, projectId)
  const replaced = latest[analysis]
  return {
    ...store,
    [projectId]: {
      latest: { ...latest, [analysis]: run },
      previous: replaced !== undefined && comparable(replaced) ? { ...previous, [analysis]: replaced } : previous,
    },
  }
}

/** The store without the runs of tabs that are no longer open; the same store when nothing goes. */
export function withOpenTabsOnly<Analysis extends string, Run>(store: RunStore<Analysis, Run>, openIds: string[]): RunStore<Analysis, Run> {
  const closed = Object.keys(store).filter((id) => !openIds.includes(id))
  if (closed.length === 0) return store
  return Object.fromEntries(Object.entries(store).filter(([id]) => openIds.includes(id)))
}

/** A run that can be laid over the one shown, with how the comparison names it. */
export interface Reference<Run> {
  /** Stays the same while the run it names is there: "previous", or "tab:" and the tab's id. */
  key: string
  label: string
  run: Run
}

/**
 * What the last run of `analysis` in `projectId` can be compared with: its own previous run, then the
 * last run of that analysis in every other open tab, in tab order. Only runs `comparable` allows.
 */
export function referencesFor<Analysis extends string, Run>(
  store: RunStore<Analysis, Run>,
  projectId: string,
  analysis: Analysis,
  tabs: { id: string; name: string }[],
  comparable: (run: Run) => boolean,
): Reference<Run>[] {
  const own = runsOf(store, projectId).previous[analysis]
  const others = tabs
    .filter((tab) => tab.id !== projectId)
    .map((tab) => ({ key: `tab:${tab.id}`, label: tab.name, run: runsOf(store, tab.id).latest[analysis] }))
  return [{ key: 'previous', label: 'Previous run', run: own }, ...others].filter(
    (reference): reference is Reference<Run> => reference.run !== undefined && comparable(reference.run),
  )
}
