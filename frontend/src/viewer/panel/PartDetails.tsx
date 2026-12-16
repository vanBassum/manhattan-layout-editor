import type { ReactNode } from "react"

import type { DesignPart, DesignPin } from "@/viewer/design"
import { Field } from "@/viewer/panel/Field"
import { KindBadge } from "@/viewer/panel/KindBadge"
import { ListButton } from "@/viewer/panel/ListButton"
import { ValueField } from "@/viewer/panel/ValueField"
import type { Selection } from "@/viewer/selection"

interface Props {
  part: DesignPart
  /** The pin that is selected. */
  pin: DesignPin | null
  onSelect: (selection: Selection) => void
  onSetValue: ((reference: string, value: string) => void) | null
  isValueTried?: boolean
  children?: ReactNode
}

export function PartDetails({
  part,
  pin,
  onSelect,
  onSetValue,
  isValueTried,
  children,
}: Props) {
  const { reference, component, footprint, value, placement, pins } = part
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
        <ValueField
          label={`Value of ${reference}`}
          value={value}
          isTried={isValueTried}
          onSave={onSetValue && ((newValue) => onSetValue(reference, newValue))}
        />
      </Field>
      {footprint && <Field name="Footprint">{footprint}</Field>}
      {placement && (
        <>
          <Field name="Position">
            {placement.x}, {placement.y} mm
          </Field>
          <Field name="Rotation">{placement.rotation}°</Field>
        </>
      )}
      {children}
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
