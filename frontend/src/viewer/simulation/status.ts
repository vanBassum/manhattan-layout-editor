import type { Standing } from "@/chart/ChartPanel"
import type { LimitFindings } from "@/viewer/simulation/limits/limits"
import type { Note } from "@/viewer/simulation/notes"

/**
 * What a notice is about, from what makes an answer worthless to what is good to know. A simulation that went well
 * can still describe a circuit that cannot be: a part over its limits is not a failed simulation.
 */
export type NoticeKind =
  /** There is no answer, or not for every trace. */
  | "failed"
  /** Something is missing or cannot be, in what is set. */
  | "input"
  /** The answer is of the circuit or the settings as they were. */
  | "outdated"
  /** There is an answer, but how good it is is not known, or it is not good. */
  | "uncertain"
  /** A part gets more than it can take. */
  | "limit"
  /** To know before reading the curves. */
  | "note"
  /** Something that was asked for did not work, such as an export. */
  | "action"

export const kindNames: Record<NoticeKind, string> = {
  failed: "Simulation",
  input: "Settings",
  outdated: "Outdated",
  uncertain: "Accuracy",
  limit: "Component limits",
  note: "Notes",
  action: "Export and loading",
}

export interface Notice {
  kind: NoticeKind
  text: string
  /** Such as "50 °C, 75 °C" or "All 4 traces": which traces it is about. */
  traces?: string | null
  /** The same for other traces, with other numbers in it. */
  alike?: Note["alike"]
  actions?: { label: string; onClick: () => void }[]
}

/** What the status button says. */
export interface Status {
  name: string
  look: "good" | "warning" | "bad" | "idle"
}

/** What was calculated, and how: the numbers behind the settings, and what to know of the method. */
export interface Details {
  title: string
  groups: DetailGroup[]
}

export interface DetailGroup {
  /** Simulation, Last run or Accuracy, so that every analysis has the same. */
  name: string
  facts: [name: string, value: string][]
  /** What the facts mean, behind an i. */
  help?: string[]
}

/** All that an analysis has to say about the state of its simulation. */
export interface Report {
  /** Null when nothing was simulated yet. */
  status: Status | null
  notices: Notice[]
  details: Details
  /** To ask once more, when the answer failed. */
  retry?: () => void
}

/** Kinds that need somebody to look; a note does not. */
export const isWarning = ({ kind }: Notice) => kind !== "note"

export const noticesOfNotes = (notes: Note[]): Notice[] =>
  notes.map(({ text, traces, isFailure, alike }) => ({
    kind: isFailure ? "failed" : "note",
    text,
    traces,
    alike,
  }))

export const noticesOfProblems = (problems: string[]): Notice[] =>
  problems.map((text) => ({ kind: "input", text }))

/** A part over its limits, and a part whose limits are not known. */
export const noticesOfFindings = (
  findings: LimitFindings | null,
  onShow: (part: string) => void
): Notice[] => [
  ...(findings?.exceeded ?? []).map(({ part, text }): Notice => ({
    kind: "limit",
    text: `${part}: ${text}`,
    actions: [{ label: `Show ${part}`, onClick: () => onShow(part) }],
  })),
  ...(findings?.unknown ?? []).map(({ part, text }): Notice => ({
    kind: "note",
    text: `${part}: ${text}`,
  })),
]

export const outdated: Notice = {
  kind: "outdated",
  text: "The circuit or the settings changed. Run it again to read the curves.",
}

/** Such as "2.3 s": how long the last run took. */
export const tookFact = (seconds: number | null): [string, string][] =>
  seconds === null ? [] : [["Took", `${seconds.toFixed(1)} s`]]

/** What every analysis can have: no answer, settings that cannot be, and an answer of what was set before. */
export function noticesOfAnalysis({
  error,
  run,
  problems,
  isStuck,
  standing,
}: {
  error: Error | null
  run: { error: string | null }
  problems: string[]
  /** Whether a change waits for a choice: then what is set now is not known. */
  isStuck: boolean
  standing: Standing
}): Notice[] {
  return [
    ...(error ? [{ kind: "failed", text: error.message } as const] : []),
    ...(run.error ? [{ kind: "failed", text: run.error } as const] : []),
    ...(isStuck ? [] : noticesOfProblems(problems)),
    ...(standing === "old" ? [outdated] : []),
  ]
}

/** Why a measurement does not count as valid yet, although nothing of it is wrong. */
export const incomplete: Notice = {
  kind: "uncertain",
  text: "A channel looks at something that was not measured. Run measures it.",
}

/** What a graph tells when a file could not be made, for its notices. */
export function exportProblem(
  onNotice: (source: string, notice: Notice | null) => void
) {
  return (text: string | null) =>
    onNotice("export", text === null ? null : { kind: "action", text })
}
