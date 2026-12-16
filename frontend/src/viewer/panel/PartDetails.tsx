import type { DesignPart, DesignPin } from "@/viewer/design"
import { ListButton } from "@/viewer/panel/ListButton"
import { Section } from "@/viewer/panel/Section"
import { SelectionHeader } from "@/viewer/panel/SelectionHeader"
import { ValueField } from "@/viewer/panel/ValueField"
import type { Selection } from "@/viewer/selection"

interface Props {
  part: DesignPart
  /** The pin that is selected. */
  pin: DesignPin | null
  onSelect: (selection: Selection | null) => void
  onSetValue: ((reference: string, value: string) => void) | null
}

export function PartDetails({ part, pin, onSelect, onSetValue }: Props) {
  const { reference, component, footprint, value, pins } = part
  return (
    <>
      <SelectionHeader
        name={reference}
        description={[component, footprint].filter(Boolean).join(" · ")}
        onClear={() => onSelect(null)}
      />
      <Section title="Value">
        <ValueField
          label={`Value of ${reference}`}
          value={value}
          onSave={onSetValue && ((newValue) => onSetValue(reference, newValue))}
        />
      </Section>
      <Section title="Pins">
        {pins.map((p) => (
          <div key={p.number} className="flex">
            <ListButton
              aria-current={p.number === pin?.number}
              onClick={() =>
                onSelect({ kind: "pin", part: reference, pin: p.number })
              }
            >
              {p.name ? `${p.number} ${p.name}` : p.number}
            </ListButton>
            <ListButton
              disabled={p.net === null}
              onClick={() => onSelect({ kind: "net", net: p.net! })}
            >
              <span className="truncate text-muted-foreground">
                {p.net ?? "–"}
              </span>
            </ListButton>
          </div>
        ))}
      </Section>
    </>
  )
}
