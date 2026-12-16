import type { Schemas } from "@/api/client"
import type { ProjectDraft } from "@/drafts/useDraft"
import type { CircuitEdit } from "@/viewer/edits"

/** What every section with settings needs. */
export interface BenchProps {
  bench: Schemas["BenchView"]
  /** Null when nothing can be changed. */
  draft: ProjectDraft | null
}

/** Changes what is on the bench. Null when that is not possible. */
export const setterOf = ({ bench, draft }: BenchProps) =>
  draft && ((edit: CircuitEdit) => draft.set(bench.version, edit))
