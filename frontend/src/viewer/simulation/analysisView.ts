import type { ComponentProps, ReactNode } from "react"

import type { Schemas } from "@/api/client"
import type { MiniCurves } from "@/chart/MiniChart"
import type { Pending } from "@/drafts/useDraft"
import type { BenchProps } from "@/viewer/simulation/bench"
import type { LimitNotes } from "@/viewer/simulation/limits/LimitNotes"
import type { LimitFindings } from "@/viewer/simulation/limits/limits"
import type { Thing } from "@/viewer/simulation/readings"
import type { Notice, Report } from "@/viewer/simulation/status"
import type { DesignPart, WireStretch } from "@/viewer/design"

type DrawnItem = Schemas["DrawnItem"]
export type Checks = ComponentProps<typeof LimitNotes>["checks"]

/** What a card in the schematic is about. */
export type Measured =
  { part: DesignPart; wire?: never } | { wire: WireStretch; part?: never }

/** What is around every graph. */
export interface GraphFrame {
  /** Comes first in its bar. */
  lead: ReactNode
  /** Tells the status what went wrong in the graph itself, such as an export. Null when it went well again. */
  onNotice: (source: string, notice: Notice | null) => void
  onShowInSchematic: () => void
}

/** What an analysis with a graph brings to the page. The page itself knows none of them. */
export interface AnalysisView {
  state: {
    error: Error | null
    pendingChannels: Pending | undefined
    run: {
      progress: { done: number; total: number } | null
      error: string | null
      /** How long the last result took, in seconds. */
      took: number | null
      cancel: () => void
    }
    /** Null when it cannot be measured. */
    start: (() => void) | null
  }
  settings: ReactNode
  /** Whether the result can be trusted, what went wrong, and what was calculated. The status button shows it. */
  report: Report
  graph: (frame: GraphFrame) => ReactNode
  /** The same result over the frequency. Left out: there is no such thing. */
  spectrum?: (frame: GraphFrame) => ReactNode
  /** Which parts get too much, in all of the result. */
  findings: LimitFindings | null
  overrides: BenchProps["overrides"]
  /** What the schematic shows of it, or how to get that. */
  explanation: ReactNode
  /** Small graphs for a card. */
  curvesOf: (subject: Measured) => MiniCurves[]
  /** A point of the graph to look at in the schematic, when that is something else than a circuit at rest. */
  point: AnalysisPoint | null
}

export interface AnalysisPoint {
  error: Error | null
  isFresh: boolean
  onMeasureAgain: () => void
  measured:
    | { items: DrawnItem[]; stretches: WireStretch[]; things: Thing[] }
    | undefined
  /** Also while the next one is on its way. */
  things: Thing[]
  /** Whether what is said of the result counts for this point too. */
  hasStatus: boolean
  /** How it stands against the limits. Null when those say nothing about it. */
  limits: {
    findings: LimitFindings | null
    checksOf: (part: string) => Checks
    /** What the checks are of. */
    about: string
  } | null
  /** More below a reading in an open card. */
  belowReading?: (name: string) => ReactNode
  cardHeight?: number
  foot?: ReactNode
}
