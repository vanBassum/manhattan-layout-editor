import type { Design, Side } from "@/viewer/design"
import { NetDetails } from "@/viewer/panel/NetDetails"
import { PanelSection } from "@/viewer/panel/PanelSection"
import { PartDetails } from "@/viewer/panel/PartDetails"
import type { Selected, Selection } from "@/viewer/selection"

interface Props {
  side: Side
  design: Design
  selected: Selected | null
  onSelect: (selection: Selection) => void
  /** Null when the design cannot be changed now. */
  onSetValue: ((reference: string, value: string) => void) | null
}

/** What is selected. */
export function SelectionSection({
  side,
  design,
  selected,
  onSelect,
  onSetValue,
}: Props) {
  const net = design.nets.find(({ name }) => name === selected?.net)
  return (
    <PanelSection
      id="selection"
      title={side === "board" && selected?.part ? "Placement" : "Selection"}
    >
      {selected?.part ? (
        <PartDetails
          key={selected.part.reference}
          part={selected.part}
          pin={selected.pin}
          onSelect={onSelect}
          onSetValue={onSetValue}
        />
      ) : net ? (
        <NetDetails net={net} onSelect={onSelect} />
      ) : (
        <p className="text-muted-foreground">
          Click a component, a pin or a net.
        </p>
      )}
    </PanelSection>
  )
}
