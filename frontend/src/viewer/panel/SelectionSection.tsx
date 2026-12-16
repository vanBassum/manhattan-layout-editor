import type { ReactNode } from "react"

import type { ProjectDraft } from "@/drafts/useDraft"
import type { Design } from "@/viewer/design"
import { NetDetails } from "@/viewer/panel/NetDetails"
import { PanelSection } from "@/viewer/panel/PanelSection"
import { PartDetails } from "@/viewer/panel/PartDetails"
import type { Selected, Selection } from "@/viewer/selection"

interface Props {
  title?: string
  design: Design
  selected: Selected | null
  onSelect: (selection: Selection) => void
  /** Null when nothing can be changed. */
  draft: ProjectDraft | null
  /** What more there is to say about it. */
  children?: ReactNode
}

/** What is selected. */
export function SelectionSection({
  title = "Selection",
  design,
  selected,
  onSelect,
  draft,
  children,
}: Props) {
  const net = design.nets.find(({ name }) => name === selected?.net)
  return (
    <PanelSection id="selection" title={title}>
      {selected?.part ? (
        <PartDetails
          key={selected.part.reference}
          part={selected.part}
          pin={selected.pin}
          onSelect={onSelect}
          version={design.status.version}
          draft={draft}
        >
          {children}
        </PartDetails>
      ) : net ? (
        <NetDetails net={net} onSelect={onSelect}>
          {children}
        </NetDetails>
      ) : (
        <p className="text-muted-foreground">
          Click a component, a pin or a net.
        </p>
      )}
    </PanelSection>
  )
}
