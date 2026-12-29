import { instrumentKinds, type InstrumentKind } from "@/bench/instruments/kinds"
import { Toolbar, ToolbarButton } from "@/components/Toolbar"

/** What a dragged instrument carries, so the bench knows it when it is dropped. */
export const instrumentType = "application/x-manhattan-instrument"

interface Props {
  /** Why this instrument cannot be put on the bench now; null when it can. */
  whyNot: (kind: InstrumentKind) => string | null
  /** Click: at the first free place. Dropping it on the bench puts it there. */
  onAdd: (kind: InstrumentKind) => void
}

/** The bar above the bench with every instrument in a row: click one, or drag it to where it should stand. */
export function InstrumentBar({ whyNot, onAdd }: Props) {
  return (
    <Toolbar label="Instruments">
      {instrumentKinds.map((kind) => {
        const { name, icon: Icon } = kind
        const why = whyNot(kind)
        return (
          <ToolbarButton
            key={name}
            name={name}
            disabled={why !== null}
            title={why ?? `Click or drag ${name} to the bench`}
            draggable={why === null}
            onDragStart={(event) => {
              event.dataTransfer.setData(instrumentType, name)
              event.dataTransfer.effectAllowed = "copy"
            }}
            onClick={() => onAdd(kind)}
          >
            <Icon />
          </ToolbarButton>
        )
      })}
    </Toolbar>
  )
}
