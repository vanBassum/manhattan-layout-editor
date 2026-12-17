import type { ProjectDraft } from "@/drafts/useDraft"
import type { DesignPart, DesignPin } from "@/viewer/design"
import { Field } from "@/viewer/panel/Field"
import { KindBadge } from "@/viewer/panel/KindBadge"
import { ListButton } from "@/viewer/panel/ListButton"
import { PartValue } from "@/viewer/panel/PartValue"
import type { Selection } from "@/viewer/selection"

interface Props {
  part: DesignPart
  /** The pin that is selected. */
  pin: DesignPin | null
  onSelect: (selection: Selection) => void
  /** The version it is in. */
  version: number
  /** Null when nothing can be changed. */
  draft: ProjectDraft | null
}

export function PartDetails({ part, pin, onSelect, version, draft }: Props) {
  const { reference, component, footprint, needsFootprint, placement, pins } =
    part
  return (
    <>
      <div className="flex items-center gap-2.5 pb-2">
        <KindBadge
          reference={reference}
          className="size-9 rounded-md text-sm"
        />
        <div className="min-w-0">
          <p className="font-semibold">{reference}</p>
          <p className="truncate text-muted-foreground">{component}</p>
        </div>
      </div>
      <Field name="Value">
        <PartValue part={part} version={version} draft={draft} />
      </Field>
      <Field name="Footprint">
        {footprint ??
          (needsFootprint ? (
            <span className="text-destructive">Not chosen yet</span>
          ) : (
            <span className="text-muted-foreground">Not on the PCB</span>
          ))}
      </Field>
      {placement && (
        <>
          <Field name="Position">
            {placement.x}, {placement.y} mm
          </Field>
          <Field name="Rotation">{placement.rotation}°</Field>
        </>
      )}
      <table className="mt-2 w-full table-fixed">
        <thead className="text-left text-[11px] text-muted-foreground">
          <tr>
            <th className="pl-1.5 font-normal">Pin</th>
            <th className="pl-1.5 font-normal">Net</th>
          </tr>
        </thead>
        <tbody>
          {pins.map((p) => (
            <tr key={p.number}>
              <td>
                <ListButton
                  aria-current={p.number === pin?.number}
                  onClick={() =>
                    onSelect({ kind: "pin", part: reference, pin: p.number })
                  }
                >
                  {p.name ? `${p.number} ${p.name}` : p.number}
                </ListButton>
              </td>
              <td>
                <ListButton
                  disabled={p.net === null}
                  onClick={() => onSelect({ kind: "net", net: p.net! })}
                >
                  <span className="truncate">{p.net ?? "–"}</span>
                </ListButton>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
