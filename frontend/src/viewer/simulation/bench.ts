import type { Schemas } from "@/api/client"
import type { ProjectDraft } from "@/drafts/useDraft"
import { targetOf, type CircuitEdit } from "@/viewer/edits"

/** What every section with settings needs. */
export interface BenchProps {
  bench: Schemas["BenchView"]
  /** Null when nothing can be changed. */
  draft: ProjectDraft | null
  /** What the analysis sets by itself. */
  overrides?: {
    /** The targets of the edits for those settings. */
    targets: ReadonlySet<string>
    /** Such as "Set by the sweep". */
    by: string
  }
}

/** What sets the setting that this edit is for, when that is not the user. */
export const overrideOf = (
  { overrides }: BenchProps,
  edit: CircuitEdit
): string | null =>
  overrides?.targets.has(targetOf(edit)) ? overrides.by : null

/** Changes what is on the bench. Null when that is not possible. */
export const setterOf = ({ bench, draft }: BenchProps) =>
  draft && ((edit: CircuitEdit) => draft.set(bench.version, edit))
