import type { DesignNet } from "@/viewer/design"
import { ListButton } from "@/viewer/panel/ListButton"
import { Section } from "@/viewer/panel/Section"
import { SelectionHeader } from "@/viewer/panel/SelectionHeader"
import type { Selection } from "@/viewer/selection"

interface Props {
  net: DesignNet
  onSelect: (selection: Selection | null) => void
}

export function NetDetails({ net, onSelect }: Props) {
  return (
    <>
      <SelectionHeader
        name={net.name}
        description="Net"
        onClear={() => onSelect(null)}
      />
      <Section title="Pins">
        {net.pins.map(({ part, pin }) => (
          <ListButton
            key={`${part}.${pin}`}
            onClick={() => onSelect({ kind: "pin", part, pin })}
          >
            {part}.{pin}
          </ListButton>
        ))}
      </Section>
    </>
  )
}
