import type { DesignNet } from "@/viewer/design"
import { ListButton } from "@/viewer/panel/ListButton"
import { PanelSection } from "@/viewer/panel/PanelSection"
import type { Selected, Selection } from "@/viewer/selection"

interface Props {
  nets: DesignNet[]
  selected: Selected | null
  onSelect: (selection: Selection) => void
}

export function NetsSection({ nets, selected, onSelect }: Props) {
  return (
    <PanelSection
      id="nets"
      title="Nets"
      isOpenAtFirst={false}
      badge={
        <span className="text-xs font-normal text-muted-foreground">
          {nets.length}
        </span>
      }
    >
      <ul className="-mx-1.5">
        {nets.map(({ name, pins }) => (
          <li key={name}>
            <ListButton
              aria-current={
                selected?.selection.kind === "net" && selected.net === name
              }
              onClick={() => onSelect({ kind: "net", net: name })}
            >
              <span className="truncate">{name}</span>
              <span className="text-muted-foreground">{pins.length}</span>
            </ListButton>
          </li>
        ))}
      </ul>
    </PanelSection>
  )
}
