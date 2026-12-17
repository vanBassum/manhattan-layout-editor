import { colorOf, shadeOf } from "@/chart/palette"
import type { ChartCurve, ChartScale } from "@/chart/types"
import { exactQuantity } from "@/components/quantity"
import type { Look } from "@/viewer/simulation/channels/looks"

/** Something to look at in a result, as a chart and its card show it. */
export interface ShownChannel {
  key: string
  title: string
  /** Left out when what it looks at is not in the circuit. */
  unit: string | undefined
  look: Look
}

export interface MeasuredChannel extends ShownChannel {
  /** Of one trace. Null when it was not measured. */
  valuesOf: (trace: number) => (number | null)[] | null
  /** Where those are, when every trace has values of x of its own. */
  xOf?: (trace: number) => number[]
  namesOf?: (trace: number) => ChartCurve["names"]
  /** What is different about its axis as long as nobody sets its scale. The same for every channel on it. */
  axis?: Partial<ChartScale>
}

export interface TraceValues {
  name: string
  unit: string
  values: number[]
}

/** A chart has an axis on the left and one on the right. */
const maxAxes = 2

/** The lines from the bottom to the top of a scale that somebody sets. */
const divisions = 8

/** Of a spectrum: from 20 dB a line, as that is a tenth. */
const levels = { isLinear: true, step: [1, 2, 5, 10, 20, 40] }

const unitScales: Record<string, Partial<ChartScale>> = {
  A: { label: "Current" },
  V: { label: "Voltage" },
  W: { label: "Power" },
  Ω: { label: "Impedance" },
  S: { label: "Admittance" },
  dB: { label: "Gain", isLinear: true, least: 1 },
  dBc: { label: "Level to the fundamental", ...levels },
  dBV: { label: "Level", ...levels },
  "dB re 1 A": { label: "Level", ...levels },
  "°": {
    label: "Phase",
    isLinear: true,
    least: 10,
    step: [1, 5, 15, 30, 45, 90, 180, 360, 720],
  },
  s: { label: "Group delay", isLinear: true, least: 1e-9 },
}

/**
 * The units that have an axis: the first on the left, the second on the right. It only depends on what is shown now, so
 * when an axis comes free the next unit gets it.
 */
export const unitsWithAxis = (channels: ShownChannel[]): string[] =>
  [
    ...new Set(
      channels
        .filter(({ look }) => !look.isHidden)
        .flatMap(({ unit }) => unit ?? [])
    ),
  ].slice(0, maxAxes)

/** Whether a channel would be shown, and has to wait until an axis is free. */
export const isWaiting = ({ look, unit }: ShownChannel, units: string[]) =>
  !look.isHidden && unit !== undefined && !units.includes(unit)

/** The id of the scale that a channel is on. */
export const scaleOf = ({ key, unit, look }: ShownChannel) =>
  look.perDivision === null ? `auto ${unit}` : `own ${key}`

/** How a trace is called. All digits count: two traces never have one name. */
export const rowOf = exactQuantity

/** A curve for every channel and every trace that is in sight, with the scales they are on. */
export function chartOfChannels(
  channels: MeasuredChannel[],
  traces: TraceValues | null,
  hiddenTraces: ReadonlySet<number>,
  isDark: boolean
): { scales: ChartScale[]; curves: ChartCurve[] } {
  const units = unitsWithAxis(channels)
  const shown = channels.filter(
    (channel) =>
      !channel.look.isHidden &&
      channel.unit !== undefined &&
      !isWaiting(channel, units)
  )
  const scales = new Map<string, ChartScale & { unit: string }>()
  const curves: ChartCurve[] = []
  for (const channel of shown) {
    const { key, title, look } = channel
    const unit = channel.unit!
    const color = colorOf(look.hue, isDark)
    const isOwn = look.perDivision !== null
    const scale = scaleOf(channel)
    const values = traces?.values ?? [null]
    const own = values.flatMap((trace, k): ChartCurve[] => {
      const measured =
        trace !== null && hiddenTraces.has(trace) ? null : channel.valuesOf(k)
      return measured
        ? [
            {
              id: `${key} ${k}`,
              scale,
              color: shadeOf(look.hue, k, values.length, isDark),
              unit,
              x: channel.xOf?.(k),
              names: channel.namesOf?.(k),
              values: measured,
              column: title,
              columnColor: color,
              row: trace === null ? null : rowOf(trace, traces!.unit),
            },
          ]
        : []
    })
    curves.push(...own)
    if (isOwn) {
      const step = look.perDivision!
      scales.set(scale, {
        id: scale,
        label: title,
        unit,
        color,
        step,
        range: [look.offset, look.offset + divisions * step],
        isLinear: unitScales[unit]?.isLinear,
      })
    } else {
      scales.set(scale, {
        label: "Value",
        ...unitScales[unit],
        ...channel.axis,
        id: scale,
        unit,
        // With more on it, it is of none of them.
        color: scales.has(scale) ? undefined : color,
      })
    }
  }
  return { scales: withAxesFirst([...scales.values()], units), curves }
}

/** First the scale of each unit that has an axis. One that somebody set by hand only gets an axis when there is room. */
function withAxesFirst(scales: ChartScale[], units: string[]): ChartScale[] {
  const first = units.flatMap((unit) => {
    const own = scales.filter((scale) => scale.unit === unit)
    return own.find(({ range }) => !range) ?? own.slice(0, 1)
  })
  return [...first, ...scales.filter((scale) => !first.includes(scale))]
}

/** What a card says of a channel that waits. */
export const waitingText = (units: string[]) =>
  `Hidden for now: both axes are in use, for ${units
    .map((unit) => nameOfUnit(unit).toLowerCase())
    .join(
      " and "
    )}. It comes back by itself when you hide or remove one of those.`

const nameOfUnit = (unit: string) => unitScales[unit]?.label ?? "Ratio"
