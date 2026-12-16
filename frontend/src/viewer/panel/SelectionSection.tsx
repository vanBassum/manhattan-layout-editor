import type { ReactNode } from "react"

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
  /** Null when the design cannot be changed now. */
  onSetValue: ((reference: string, value: string) => void) | null
  /** Whether the value of the part is tried and not saved. */
  isValueTried?: boolean
  /** What more there is to say about it. */
  children?: ReactNode
}

/** What is selected. */
export function SelectionSection({
  title = "Selection",
  design,
  selected,
  onSelect,
  onSetValue,
  isValueTried,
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
          onSetValue={onSetValue}
          isValueTried={isValueTried}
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
