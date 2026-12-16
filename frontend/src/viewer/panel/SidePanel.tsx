import type { ReactNode } from "react"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export type PanelTab = "details" | "problems" | "history"

interface Props {
  tab: PanelTab
  onTab: (tab: PanelTab) => void
  problemCount: number
  details: ReactNode
  problems: ReactNode
  history: ReactNode
}

export function SidePanel({
  tab,
  onTab,
  problemCount,
  details,
  problems,
  history,
}: Props) {
  return (
    <aside className="h-2/5 shrink-0 border-t md:h-auto md:w-72 md:border-t-0 md:border-l">
      <Tabs
        value={tab}
        onValueChange={(value: PanelTab) => onTab(value)}
        className="h-full gap-0"
      >
        <TabsList className="m-2 w-auto">
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="problems">
            Problems{" "}
            {problemCount > 0 && (
              <span className="text-destructive">{problemCount}</span>
            )}
          </TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
        <PanelContent value="details">{details}</PanelContent>
        <PanelContent value="problems">{problems}</PanelContent>
        <PanelContent value="history">{history}</PanelContent>
      </Tabs>
    </aside>
  )
}

function PanelContent(props: { value: PanelTab; children: ReactNode }) {
  return (
    <TabsContent className="min-h-0 overflow-y-auto px-2 pb-3" {...props} />
  )
}
