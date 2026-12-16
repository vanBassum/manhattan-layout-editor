import type { ReactNode } from "react"

import type { DesignNet } from "@/viewer/design"
import { ListButton } from "@/viewer/panel/ListButton"
import type { Selection } from "@/viewer/selection"

interface Props {
  net: DesignNet
  onSelect: (selection: Selection) => void
  children?: ReactNode
}

export function NetDetails({ net, onSelect, children }: Props) {
  return (
    <>
      <p className="truncate font-semibold">{net.name}</p>
      <p className="pb-2 text-muted-foreground">
        {net.pins.length === 1
          ? "Net with 1 pin"
          : `Net with ${net.pins.length} pins`}
      </p>
      {children}
      <div className="-mx-1.5 grid grid-cols-3">
        {net.pins.map(({ part, pin }) => (
          <ListButton
            key={`${part}.${pin}`}
            onClick={() => onSelect({ kind: "pin", part, pin })}
          >
            {part}.{pin}
          </ListButton>
        ))}
      </div>
    </>
  )
}
