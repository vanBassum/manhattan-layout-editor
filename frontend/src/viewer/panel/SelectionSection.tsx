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
  /** What there is to say about a net in few words, beside each pin on it. */
  noteOf?: (net: string) => ReactNode
}

/** What is selected. Nothing when that is nothing. */
export function SelectionSection({
  title = "Selection",
  design,
  selected,
  onSelect,
  draft,
  children,
  noteOf,
}: Props) {
  const net = design.nets.find(({ name }) => name === selected?.net)
  if (!selected?.part && !net) {
    return null
  }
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
          noteOf={noteOf}
        >
          {children}
        </PartDetails>
      ) : (
        <NetDetails net={net!} onSelect={onSelect}>
          {children}
        </NetDetails>
      )}
    </PanelSection>
  )
}
