import type { Design } from "@/viewer/design"
import { DesignOverview } from "@/viewer/panel/DesignOverview"
import { NetDetails } from "@/viewer/panel/NetDetails"
import { PartDetails } from "@/viewer/panel/PartDetails"
import type { Selected, Selection } from "@/viewer/selection"

interface Props {
  design: Design
  selected: Selected | null
  onSelect: (selection: Selection | null) => void
  /** Null when the design cannot be changed now. */
  onSetValue: ((reference: string, value: string) => void) | null
}

/** What is selected, or everything there is to select. */
export function DetailsPanel({
  design,
  selected,
  onSelect,
  onSetValue,
}: Props) {
  if (selected?.part) {
    return (
      <PartDetails
        key={selected.part.reference}
        part={selected.part}
        pin={selected.pin}
        onSelect={onSelect}
        onSetValue={onSetValue}
      />
    )
  }
  const net = design.nets.find(({ name }) => name === selected?.net)
  return net ? (
    <NetDetails net={net} onSelect={onSelect} />
  ) : (
    <DesignOverview design={design} onSelect={onSelect} />
  )
}
