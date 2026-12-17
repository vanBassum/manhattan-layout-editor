import type { Schemas } from "@/api/client"
import type { ProjectDraft } from "@/drafts/useDraft"
import type { CircuitEdit } from "@/viewer/edits"

/** What every section with settings needs. */
export interface BenchProps {
  bench: Schemas["BenchView"]
  /** Null when nothing can be changed. */
  draft: ProjectDraft | null
  /** What the analysis sets by itself, by the target of its edit. */
  swept?: ReadonlySet<string>
}

/** In place of what was typed there. */
export const sweptText = "Set by the sweep"

/** Changes what is on the bench. Null when that is not possible. */
export const setterOf = ({ bench, draft }: BenchProps) =>
  draft && ((edit: CircuitEdit) => draft.set(bench.version, edit))
