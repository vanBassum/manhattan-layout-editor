import type { Schemas } from "@/api/client"
import { targetOf, type CircuitEdit } from "@/viewer/edits"

/** What every section with settings needs. */
export interface BenchProps {
  bench: Schemas["BenchView"]
  /** What is tried and not saved. */
  tried: CircuitEdit[]
  /** Changes it; true once that is done, false when it is refused. Null when it cannot be changed now. */
  onChange: ((edit: CircuitEdit) => Promise<boolean>) | null
}

/** Whether the setting that this edit is about is tried. */
export const isTried = (tried: CircuitEdit[], edit: CircuitEdit) =>
  tried.some((other) => targetOf(other) === targetOf(edit))
