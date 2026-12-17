import { hues } from "@/chart/palette"
import { useStored } from "@/settings/useStored"
import type { SweepChannel } from "@/viewer/simulation/sweep/sweep"

/** How a channel looks. That is up to each browser; what is measured is in the project. */
export interface Look {
  /** Its place in the palette. */
  hue: number
  isHidden: boolean
  /** The distance between two lines. Null: so that it fits, together with the others of its unit. */
  perDivision: number | null
  /** The value at the bottom, when the scale is its own. */
  offset: number
}

/** By reading. */
type Looks = Record<string, Partial<Look>>

const noLooks: Looks = {}

export function useLooks(projectId: string, channels: SweepChannel[]) {
  const [stored, change] = useStored(`sweep.looks.${projectId}`, noLooks)
  const looks = looksOf(stored, channels)
  // A channel that comes or goes does not change the hue of another one, so once something changes they are kept.
  const withHues = (current: Looks): Looks => ({
    ...current,
    ...Object.fromEntries(
      channels.map(({ reading }, k) => [
        reading,
        { ...current[reading], hue: looks[k].hue },
      ])
    ),
  })
  return {
    looks,
    /** Before the channels become others. One with another reading still is the same channel, so it keeps its hue. */
    keepHues: (next: SweepChannel[]) =>
      change((current) => {
        const kept = withHues(current)
        const isReplaced = next.length === channels.length
        const taken = new Set(looks.map(({ hue }) => hue))
        next.forEach(({ reading }, k) => {
          if (channels.some((channel) => channel.reading === reading)) {
            return
          }
          const hue = isReplaced ? looks[k].hue : freeHue(taken)
          taken.add(hue)
          kept[reading] = { hue }
        })
        return kept
      }),
    changeLook: (reading: string, update: Partial<Look>) =>
      change((current) => {
        const all = withHues(current)
        return { ...all, [reading]: { ...all[reading], ...update } }
      }),
  }
}

/** Who has no hue yet gets the first that nobody has. */
function looksOf(stored: Looks, channels: SweepChannel[]): Look[] {
  const taken = new Set(channels.map(({ reading }) => stored[reading]?.hue))
  return channels.map(({ reading }) => {
    const look = stored[reading]
    const hue = look?.hue ?? freeHue(taken)
    taken.add(hue)
    return { isHidden: false, perDivision: null, offset: 0, ...look, hue }
  })
}

const freeHue = (taken: ReadonlySet<number | undefined>) =>
  Math.max(
    0,
    hues.findIndex((_, k) => !taken.has(k))
  )
