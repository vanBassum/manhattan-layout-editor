import { rowOf } from "@/viewer/simulation/channels/channelChart"

interface Traces {
  unit: string
  values: number[]
}

/** Something to know about the curves, once for all traces that it counts for. */
export interface Note {
  text: string
  /** Such as "50 °C, 75 °C" or "All 4 traces". Null when there is only one trace. */
  traces: string | null
  isFailure: boolean
  /** The same for other traces, with other numbers in it. */
  alike: { text: string; traces: string | null }[]
}

/** Such as "1.1 µF, 3.3 µF to 5.5 µF": three or more in a row are one. */
function namesOf({ values, unit }: Traces, traces: number[]): string {
  const name = (trace: number) => rowOf(values[trace], unit)
  if (values.length > 1 && traces.length === values.length) {
    return `All ${values.length} traces`
  }
  const rows: number[][] = []
  for (const trace of traces) {
    const last = rows.at(-1)
    if (last?.at(-1) === trace - 1) {
      last.push(trace)
    } else {
      rows.push([trace])
    }
  }
  return rows
    .map((row) =>
      row.length > 2
        ? `${name(row[0])} to ${name(row[row.length - 1])}`
        : row.map(name).join(", ")
    )
    .join(", ")
}

/** What a note says, whatever the numbers in it are. */
const kindOf = (text: string) =>
  text.replace(/-?\d+(\.\d+)?( ?[pnµmkMG]?(Hz|dB|°|V|A|W|s))?/g, "#")

/** What is known of single traces, the same only once. */
export function gathered(
  all: { trace: number; text: string; isFailure: boolean }[],
  traces: Traces | null
): Note[] {
  const tracesOf = (text: string) => [
    ...new Set(
      all.filter((note) => note.text === text).map(({ trace }) => trace)
    ),
  ]
  const kinds = new Set(all.map(({ text }) => kindOf(text)))
  return [...kinds].map((kind) => {
    const notes = all.filter(({ text }) => kindOf(text) === kind)
    const [most, ...alike] = [...new Set(notes.map(({ text }) => text))]
      .map((text) => ({ text, of: tracesOf(text).sort((a, b) => a - b) }))
      .sort((a, b) => b.of.length - a.of.length)
      .map(({ text, of }) => ({ text, traces: traces && namesOf(traces, of) }))
    return { ...most, isFailure: notes[0].isFailure, alike }
  })
}
