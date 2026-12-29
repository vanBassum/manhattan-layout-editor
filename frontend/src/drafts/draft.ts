import type { Schemas } from "@/api/client"
import { summaryOf, targetOf, type CircuitEdit } from "@/drafts/edits"

/** An edit that is not saved yet, and the version that was on the screen when it was made. */
export type Change = Schemas["DraftChange"]

/** What is not saved of a project, and how it came to that. */
export interface Draft {
  /** At most one for each setting, in the order in which the settings were first changed. */
  changes: Change[]
  past: Moment[]
  future: Moment[]
}

/** What the changes were before or after a step, and what that step was. */
interface Moment {
  changes: Change[]
  summary: string
}

export const noDraft: Draft = { changes: [], past: [], future: [] }

/** A draft as the backend takes it: one that is older can have an edit that is called otherwise now, or is gone. */
export function withCurrentEdits(draft: Draft): Draft {
  const current = (changes: Change[]) =>
    changes.flatMap((change) => {
      const edit = currentEdit(change.edit)
      return edit ? [{ ...change, edit }] : []
    })
  const currentMoments = (moments: Moment[]) =>
    moments.map((moment) => ({ ...moment, changes: current(moment.changes) }))
  return {
    changes: current(draft.changes),
    past: currentMoments(draft.past),
    future: currentMoments(draft.future),
  }
}

const goneEdits = ["set_source", "set_sweep", "set_channels", "set_x_axis"]

function currentEdit(stored: CircuitEdit): CircuitEdit | null {
  const type: string = stored.type
  if (goneEdits.includes(type)) return null
  if (type === "set_temperature") {
    return { ...stored, type: "set_environment" } as CircuitEdit
  }
  // A sweeper had a target once.
  const edit = { ...stored }
  if ("target" in edit) delete edit.target
  return edit
}

/** How many steps can be undone. */
const longestPast = 100

export const isSame = (a: Change, b: Change) =>
  JSON.stringify(a) === JSON.stringify(b)

const includes = (changes: Change[], change: Change) =>
  changes.some((other) => isSame(other, change))

const isAbout = (change: Change, target: string) =>
  targetOf(change.edit) === target

function stepped(draft: Draft, changes: Change[], summary: string): Draft {
  return {
    changes,
    past: [...draft.past, { changes: draft.changes, summary }].slice(
      -longestPast
    ),
    future: [],
  }
}

/** A change takes the place of the one before it to the same setting. */
export function withChange(draft: Draft, change: Change): Draft {
  const { changes } = draft
  if (includes(changes, change)) {
    return draft
  }
  const target = targetOf(change.edit)
  return stepped(
    draft,
    changes.some((other) => isAbout(other, target))
      ? changes.map((other) => (isAbout(other, target) ? change : other))
      : [...changes, change],
    summaryOf([change.edit])
  )
}

/** Somebody chose for what is saved. */
export function withoutChange(draft: Draft, change: Change): Draft {
  return includes(draft.changes, change)
    ? stepped(
        draft,
        draft.changes.filter((other) => !isSame(other, change)),
        `Not: ${summaryOf([change.edit])}`
      )
    : draft
}

/** Nothing is left to save. It can still be undone. */
export const discarded = (draft: Draft): Draft =>
  draft.changes.length > 0 ? stepped(draft, [], "Discard changes") : draft

export function undone(draft: Draft): Draft {
  const { changes, past, future } = draft
  const before = past.at(-1)
  return before
    ? {
        changes: before.changes,
        past: past.slice(0, -1),
        future: [{ changes, summary: before.summary }, ...future],
      }
    : draft
}

export function redone(draft: Draft): Draft {
  const { changes, past, future } = draft
  const [after, ...rest] = future
  return after
    ? {
        changes: after.changes,
        past: [...past, { changes, summary: after.summary }],
        future: rest,
      }
    : draft
}

/** Without changes that turned out to be what is saved already. That is no step: nothing looks different. */
export function withoutNeedless(draft: Draft, needless: Change[]): Draft {
  return draft.changes.some((change) => includes(needless, change))
    ? {
        ...draft,
        changes: draft.changes.filter((change) => !includes(needless, change)),
      }
    : draft
}

/** What was saved is history now. A change that was made meanwhile, in another tab, is not among it and stays. */
export const afterSave = (draft: Draft, saved: Change[]): Draft => ({
  changes: draft.changes.filter((change) => !includes(saved, change)),
  past: [],
  future: [],
})
