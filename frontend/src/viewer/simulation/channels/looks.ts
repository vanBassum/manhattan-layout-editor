import { hues } from "@/chart/palette"
import { useStored } from "@/settings/useStored"

/** How a channel looks. That is up to each browser; what is measured is in the project. */
export interface Look {
  /** Its place in the palette. */
  hue: number
  isHidden: boolean
  /** The distance between two lines. Null: so that it fits, together with the others of its unit. */
  perDivision: number | null
  /** The value at the bottom, when the scale is its own. On an oscilloscope that in the middle. */
  offset: number
  /** On an oscilloscope, whether what is always there is left out: then it goes around 0. */
  isAc?: boolean
}

/** By the key of a channel: what it looks at. */
type Looks = Record<string, Partial<Look>>

const noLooks: Looks = {}

/** @param storageKey One for each project and analysis. */
export function useLooks(storageKey: string, keys: string[]) {
  const [stored, change] = useStored(storageKey, noLooks)
  const looks = looksOf(stored, keys)
  // A channel that comes or goes does not change the hue of another one, so once something changes they are kept.
  const withHues = (current: Looks): Looks => ({
    ...current,
    ...Object.fromEntries(
      keys.map((key, k) => [key, { ...current[key], hue: looks[k].hue }])
    ),
  })
  return {
    looks,
    /** Before the channels become others. One that looks at something else still is the same channel, so it keeps its hue. */
    keepHues: (next: string[]) =>
      change((current) => {
        const kept = withHues(current)
        const isReplaced = next.length === keys.length
        const taken = new Set(looks.map(({ hue }) => hue))
        next.forEach((key, k) => {
          if (keys.includes(key)) {
            return
          }
          const hue = isReplaced ? looks[k].hue : freeHue(taken)
          taken.add(hue)
          kept[key] = { hue }
        })
        return kept
      }),
    changeLook: (key: string, update: Partial<Look>) =>
      change((current) => {
        const all = withHues(current)
        return { ...all, [key]: { ...all[key], ...update } }
      }),
  }
}

/** Who has no hue yet gets the first that nobody has. */
function looksOf(stored: Looks, keys: string[]): Look[] {
  const taken = new Set(keys.map((key) => stored[key]?.hue))
  return keys.map((key) => {
    const look = stored[key]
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
