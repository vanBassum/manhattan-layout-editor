import type { ReactNode } from "react"

import type { Project } from "@/viewer/useProject"

/** The instruments, in the order of the menu. */
export const analyses = {
  "operating-point": "DC operating point",
  sweep: "Parameter sweep",
}

export type Analysis = keyof typeof analyses

/** What the page of every instrument gets. */
export interface AnalysisPageProps {
  project: Project
  /** To go to another one. */
  analysisMenu: ReactNode
}
