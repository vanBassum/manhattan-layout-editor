import type { Design } from "@/viewer/design"
import { ListButton } from "@/viewer/panel/ListButton"
import { Section } from "@/viewer/panel/Section"
import type { Selection } from "@/viewer/selection"

interface Props {
  design: Design
  onSelect: (selection: Selection) => void
}

export function DesignOverview({ design, onSelect }: Props) {
  const { parts, nets, partsNotOnBoard } = design
  return (
    <>
      {parts.length > 0 && (
        <Section title="Parts">
          {parts.map(({ reference, value }) => (
            <ListButton
              key={reference}
              onClick={() => onSelect({ kind: "part", part: reference })}
            >
              <span>{reference}</span>
              <span className="truncate text-muted-foreground">{value}</span>
            </ListButton>
          ))}
        </Section>
      )}
      {partsNotOnBoard.length > 0 && (
        <Section title="Not on the board">
          <p className="px-1.5">{partsNotOnBoard.join(", ")}</p>
        </Section>
      )}
      {nets.length > 0 && (
        <Section title="Nets">
          {nets.map(({ name, pins }) => (
            <ListButton
              key={name}
              onClick={() => onSelect({ kind: "net", net: name })}
            >
              <span className="truncate">{name}</span>
              <span className="text-muted-foreground">{pins.length}</span>
            </ListButton>
          ))}
        </Section>
      )}
    </>
  )
}
