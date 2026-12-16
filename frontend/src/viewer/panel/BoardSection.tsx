import type { BoardFacts } from "@/viewer/design"
import { Field } from "@/viewer/panel/Field"
import { PanelSection } from "@/viewer/panel/PanelSection"

export function BoardSection({ isolation, size }: BoardFacts) {
  return (
    <PanelSection id="board" title="Board">
      <Field name="Isolation">{isolation} mm</Field>
      {size && (
        <Field name="Size">
          {size[0].toFixed(1)} × {size[1].toFixed(1)} mm
        </Field>
      )}
    </PanelSection>
  )
}
