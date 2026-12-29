import type { CircuitEdit } from "@/drafts/edits"

/** The first free name for a new instrument: V1, V2 and so on. A part of the schematic keeps its own reference. */
export function nextName(taken: string[], prefix: string): string {
  for (let n = 1; ; n++) {
    if (!taken.includes(`${prefix}${n}`)) return `${prefix}${n}`
  }
}

/**
 * Two terminals for a new instrument, so it can be used at once: back to ground when there is a terminal for it, as on
 * a real bench, but any two will do. Null when there are not two terminals to connect it to.
 */
export function endsOf(
  terminals: string[]
): { positive: string; negative: string } | null {
  if (terminals.length < 2) return null
  const negative =
    terminals.find((terminal) => terminal.toUpperCase() === "GND") ??
    terminals[1]
  return {
    positive: terminals.find((terminal) => terminal !== negative)!,
    negative,
  }
}

/**
 * The edits to all instruments of one kind when an instrument, of whatever kind, is called otherwise. In a draft every
 * change stands on its own, so the instrument itself is taken away and comes back under its new name.
 * @param renamedIn The same instrument with the new name in its formulas.
 */
export function renameEdits<TInstrument extends { name: string }>(
  instruments: TInstrument[],
  from: string,
  to: string,
  {
    renamedIn,
    set,
    remove,
  }: {
    renamedIn: (instrument: TInstrument) => TInstrument
    set: (instrument: TInstrument) => CircuitEdit
    remove: (name: string) => CircuitEdit
  }
): CircuitEdit[] {
  return instruments.flatMap((instrument) => {
    const renamed = renamedIn(instrument)
    if (instrument.name === from) {
      return [remove(from), set({ ...renamed, name: to })]
    }
    const isSame = JSON.stringify(renamed) === JSON.stringify(instrument)
    return isSame ? [] : [set(renamed)]
  })
}
