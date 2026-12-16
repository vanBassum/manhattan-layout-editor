import { useStored } from "@/settings/useStored"

const none: string[] = []

/**
 * The readings that somebody keeps in sight, by their names. The browser remembers them for each project and each
 * analysis, also when a reading is not there for a while.
 */
export function useWatchList(projectId: string, analysis: string) {
  const [names, change] = useStored(`watch.${projectId}.${analysis}`, none)
  return {
    names,
    toggle: (name: string) =>
      change((current) =>
        current.includes(name)
          ? current.filter((other) => other !== name)
          : [...current, name]
      ),
  }
}

export type WatchList = ReturnType<typeof useWatchList>
