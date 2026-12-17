import { useMemo, useRef, useState } from "react"

import type { Frame } from "@/chart/ChartPanel"
import type { Range } from "@/chart/range"
import { useStored } from "@/settings/useStored"
import type { Look } from "@/viewer/simulation/channels/looks"
import type { SweepChannel } from "@/viewer/simulation/sweep/sweep"
import {
  atFirst,
  crossingNear,
  fitted,
  sightOf,
  snapped,
  stepAfter,
  stepBefore,
  type Crossing,
  type ScopeSettings,
  type Trigger,
} from "@/viewer/simulation/transient/scope"
import {
  curveOf,
  type TransientResult,
} from "@/viewer/simulation/transient/transient"
import { seen } from "@/viewer/simulation/transient/transientCurves"

/** How far a wheel has to turn for the next time per division. A button does that at once. */
const enough = Math.log(1.35)

interface Options {
  projectId: string
  /** All of the measurement. Null as long as there is none. */
  result: TransientResult | null
  /** The same, with more steps of a part of it. */
  detailed: TransientResult | null
  channels: SweepChannel[]
  looks: Look[]
  /** The one that the trigger looks at: the others are shown at the same time as that one. */
  trace: number
}

/** The knobs of the oscilloscope, and what they come to for this measurement. The browser remembers them. */
export function useScope({
  projectId,
  result,
  detailed,
  channels,
  looks,
  trace,
}: Options) {
  const [settings, change] = useStored<ScopeSettings>(
    `transient.scope.${projectId}`,
    atFirst
  )
  const { trigger } = settings
  const index = Math.max(
    0,
    channels.findIndex(({ reading }) => reading === trigger.source)
  )
  const channel = channels.at(index)
  const isAc = looks.at(index)?.isAc === true
  const { isOff, isRising } = trigger

  const all = useMemo(
    () =>
      result && channel && !isOff
        ? curveSeen(result, channel, isAc, trace)
        : null,
    [result, channel, isOff, isAc, trace]
  )
  const extent = useMemo(() => all && extentOf(all.values), [all])
  const level = trigger.level ?? (extent ? middleOf(extent) : null)
  const span = useMemo(
    (): Range => (result ? [result.time.start, result.time.stop] : [0, 1]),
    [result]
  )
  const coarse = useMemo(
    () =>
      all && level !== null
        ? crossingNear(all.seconds, all.values, level, isRising, middleOf(span))
        : null,
    [all, level, isRising, span]
  )
  // A long measurement is a summary, and its steps can be far apart. Once there are more of them the moment is known better,
  // and that stays, also when somebody looks elsewhere.
  const finer = useMemo(() => {
    const part =
      coarse && detailed && detailed !== result && channel
        ? curveSeen(detailed, channel, isAc, trace)
        : null
    return part && coarse && level !== null
      ? crossingNear(part.seconds, part.values, level, isRising, coarse.at)
      : null
  }, [coarse, detailed, result, channel, isAc, trace, level, isRising])
  const [best, setBest] = useState<{ of: Crossing; known: Crossing } | null>(
    null
  )
  const known = best && best.of === coarse ? best.known : coarse
  if (coarse && finer && known && finer.within < known.within) {
    setBest({ of: coarse, known: finer })
  }

  const zero = known?.at ?? 0
  const sight = sightOf(settings, zero, span)

  const turned = useRef(0)
  const carried = useRef(0)
  const set = (
    update: Partial<Pick<ScopeSettings, "perDivision" | "position">>
  ) => {
    turned.current = 0
    carried.current = 0
    change((current) => ({ ...current, ...update }))
  }

  const frame: Frame = {
    range: sight.range,
    fit: () => set(fitted(zero, span)),
    change: (update) =>
      change((current) => {
        const { range, perDivision, position } = sightOf(current, zero, span)
        const next = update(range)
        if (next === range) {
          return current
        }
        const factor = (next[1] - next[0]) / (range[1] - range[0])
        if (Math.abs(factor - 1) < 1e-6) {
          const asked = position + next[0] - range[0] + carried.current
          const placed = snapped(asked, perDivision)
          carried.current = asked - placed
          return { ...current, perDivision, position: placed }
        }
        const turn = Math.log(factor)
        turned.current =
          turned.current * turn < 0 ? turn : turned.current + turn
        if (Math.abs(turned.current) < enough) {
          return current
        }
        const wanted =
          turn > 0 ? stepAfter(perDivision) : stepBefore(perDivision)
        turned.current = 0
        carried.current = 0
        if (
          wanted > 2 * (span[1] - span[0]) ||
          wanted < (span[1] - span[0]) * 1e-6
        ) {
          return current
        }
        // What was under the mouse stays there.
        const still =
          (next[0] * (range[1] - range[0]) - range[0] * (next[1] - next[0])) /
          (range[1] - range[0] - (next[1] - next[0]))
        const ratio = wanted / perDivision
        const middle = still + (middleOf(range) - still) * ratio
        return {
          ...current,
          perDivision: wanted,
          position: snapped(middle - zero, wanted),
        }
      }),
  }

  return {
    frame,
    perDivision: sight.perDivision,
    position: sight.position,
    /** All of the measurement, in s. */
    length: span[1] - span[0],
    /** In s from the start of the simulation. Undefined when there is no trigger: then the time is from that start. */
    zero: known?.at,
    trigger: {
      ...trigger,
      source: channel?.reading ?? null,
      index,
      /** The one that counts. Null when nothing is measured yet. */
      levelNow: level,
      isFound: coarse !== null,
    },
    /** What is in the middle stays there. As long as nobody chose that, it is the trigger. */
    setPerDivision: (perDivision: number) => set({ perDivision }),
    setPosition: (position: number) =>
      set({ perDivision: sight.perDivision, position }),
    setTrigger: (update: Partial<Trigger>) =>
      change((current) => ({
        ...current,
        trigger: { ...current.trigger, ...update },
      })),
  }
}

export type Scope = ReturnType<typeof useScope>

function curveSeen(
  result: TransientResult,
  channel: SweepChannel,
  isAc: boolean,
  trace: number
) {
  const curve = curveOf(result, channel.reading, trace)
  return curve
    ? {
        seconds: result.curves[trace].seconds,
        values: seen(curve, channel, { isAc }),
      }
    : null
}

function extentOf(values: (number | null)[]): Range | null {
  let [low, high] = [Infinity, -Infinity]
  for (const value of values) {
    if (value !== null) {
      low = Math.min(low, value)
      high = Math.max(high, value)
    }
  }
  return low < high ? [low, high] : null
}

const middleOf = ([from, to]: Range) => (from + to) / 2
