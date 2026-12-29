import { hasPrefix } from "@/components/quantity"

/** Something that can be put in a field in place of what is typed there. */
export interface Suggestion {
  /** What comes in the field, such as "V1.Voltage". */
  text: string
  /** What the list shows, when the group says the rest. */
  name?: string
  /** Beside it, in small grey, such as what it is now or what choosing it does besides. */
  detail?: string
  /** Suggestions of the same group come after each other. */
  group?: string
}

/** What can take the place of a part of the text, which is the word that is being typed. */
export interface Completion {
  from: number
  to: number
  suggestions: Suggestion[]
}

export const noCompletion: Completion = { from: 0, to: 0, suggestions: [] }

/** What has the word somewhere in it, and what begins with it first. Not what is the word already. */
function matching(suggestions: Suggestion[], word: string): Suggestion[] {
  const typed = word.toLowerCase()
  const isStart = ({ text }: Suggestion) => text.toLowerCase().startsWith(typed)
  const found = suggestions.filter(
    ({ text }) => text !== word && text.toLowerCase().includes(typed)
  )
  return [...found.filter(isStart), ...found.filter((each) => !isStart(each))]
}

/** For a field that is one of these, whole. */
export const completeChoice = (
  text: string,
  options: Suggestion[]
): Completion => ({
  from: 0,
  to: text.length,
  suggestions: matching(options, text),
})

/** For a formula: the name at the caret, or all of them where a value has to come. */
export function completeName(
  text: string,
  caret: number,
  names: Suggestion[]
): Completion {
  const before = text.slice(0, caret)
  const word = /[^\s+*/()-]*$/.exec(before)![0]
  const from = caret - word.length
  const isExpected = /(^|[+*/(-])\s*$/.test(before.slice(0, from))
  if (!isExpected || /^[\d.]/.test(word)) return noCompletion
  const after = /^[^\s+*/()-]*/.exec(text.slice(caret))![0]
  return { from, to: caret + after.length, suggestions: matching(names, word) }
}

/**
 * For a number that a space or a letter comes after: the unit, with the prefixes that are in use. A number alone is
 * finished, so that Tab goes on to the next field.
 */
export function completeUnit(text: string, unit: string): Completion {
  const typed = /^([-−]?[\d.,]+(?:e[-+]?\d+)?)(\s+|\s*(?=[a-zµ°]))(.*)$/i.exec(
    text
  )
  if (!typed || unit === "") return noCompletion
  const [, number, , letters] = typed
  const word = letters.replace(/^u/, "µ")
  const units = hasPrefix(unit)
    ? ["", "m", "µ", "n", "k"].map((prefix) => prefix + unit)
    : [unit]
  return {
    from: 0,
    to: text.length,
    suggestions: units
      .filter((each) => each.startsWith(word) && each !== letters)
      .map((each) => ({ text: `${number} ${each}` })),
  }
}
