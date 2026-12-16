import type { Schemas } from "@/api/client"

/** A change to what a circuit does, and not to how it is drawn. It can be tried before it is saved. */
export type CircuitEdit = Schemas["CircuitEdit"]

/** What an edit is about. A later edit with the same target takes the place of the one before it. */
export function targetOf(edit: CircuitEdit): string {
  switch (edit.type) {
    case "set_value":
    case "set_trimmer":
      return `${edit.type} ${edit.reference}`
    case "set_source":
      return `${edit.type} ${edit.net}`
    case "set_model":
      return `${edit.type} ${edit.value}`
    case "set_temperature":
      return edit.type
  }
}

/** The edits that still count, in the order in which they were first made. */
export const latestOf = (edits: CircuitEdit[]): CircuitEdit[] => [
  ...new Map(edits.map((edit) => [targetOf(edit), edit])).values(),
]

/** An edit in a few words, such as "RV1 80 %". */
export function nameOf(edit: CircuitEdit): string {
  switch (edit.type) {
    case "set_value":
      return `${edit.reference} ${edit.value || "without a value"}`
    case "set_trimmer":
      return edit.percent === null
        ? `${edit.reference} not set`
        : `${edit.reference} ${edit.percent} %`
    case "set_source":
      return edit.volts === null
        ? `no source on ${edit.net}`
        : `${edit.net} ${edit.volts} V`
    case "set_model":
      return edit.text === null
        ? `no model for ${edit.value}`
        : `model for ${edit.value}`
    case "set_temperature":
      return `${edit.celsius} °C`
  }
}

/** What was done, as the history keeps it. */
export function summaryOf(edits: CircuitEdit[]): string {
  const all = sentence(edits.map(phraseOf).join(", "))
  return all.length <= longestSummary
    ? all
    : sentence(`${phraseOf(edits[0])}, and ${edits.length - 1} more`).slice(
        0,
        longestSummary
      )
}

/** The backend takes no more. */
const longestSummary = 200

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function phraseOf(edit: CircuitEdit): string {
  switch (edit.type) {
    case "set_value":
      return edit.value
        ? `set ${edit.reference} to ${edit.value}`
        : `clear the value of ${edit.reference}`
    case "set_trimmer":
      return edit.percent === null
        ? `forget how ${edit.reference} is set`
        : `set ${edit.reference} to ${edit.percent} %`
    case "set_source":
      return edit.volts === null
        ? `remove the source on ${edit.net}`
        : `put ${edit.volts} V on ${edit.net}`
    case "set_model":
      return edit.text === null
        ? `remove the model of ${edit.value}`
        : `set the model of ${edit.value}`
    case "set_temperature":
      return `measure at ${edit.celsius} °C`
  }
}
