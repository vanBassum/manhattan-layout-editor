import { Search } from "lucide-react"
import { useState } from "react"

import { Input } from "@/components/ui/input"
import type { Design, DesignPart } from "@/viewer/design"
import { KindBadge } from "@/viewer/panel/KindBadge"
import { ListButton } from "@/viewer/panel/ListButton"
import { SidePanel } from "@/viewer/panel/SidePanel"
import type { Selected, Selection } from "@/viewer/selection"

interface Props {
  design: Design | undefined
  selected: Selected | null
  onSelect: (selection: Selection) => void
}

/** Everything in the design, to find and to pick. */
export function PartsPanel({ design, selected, onSelect }: Props) {
  const [search, setSearch] = useState("")
  const found = design?.parts.filter((part) => matches(part, search))

  return (
    <SidePanel
      side="left"
      title="Components"
      count={design?.parts.length}
      initialWidth={248}
    >
      <div className="relative p-1.5 pb-1">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Search components"
          placeholder="Search components"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="pl-7.5"
        />
      </div>
      <ul className="space-y-px px-1.5 pb-2 text-[13px]">
        {found?.map(({ reference, value, footprint, needsFootprint }) => (
          <li key={reference}>
            <ListButton
              aria-current={selected?.part?.reference === reference}
              onClick={() => onSelect({ kind: "part", part: reference })}
              className="grid grid-cols-[22px_2.75em_1fr_auto] items-center gap-x-1.5"
            >
              <KindBadge reference={reference} />
              <span className="font-medium">{reference}</span>
              <span className="truncate">{value}</span>
              <span className="max-w-24 truncate text-[11px] text-muted-foreground">
                {needsFootprint ? "No footprint" : footprint}
              </span>
            </ListButton>
          </li>
        ))}
      </ul>
      {found?.length === 0 && search !== "" && (
        <p className="px-3.5 text-[13px] text-muted-foreground">
          Nothing found.
        </p>
      )}
      {design && design.partsNotOnBoard.length > 0 && (
        <p className="border-t px-3.5 py-2.5 text-[13px] text-muted-foreground">
          Not on the PCB: {design.partsNotOnBoard.join(", ")}
        </p>
      )}
    </SidePanel>
  )
}

const matches = (part: DesignPart, search: string) =>
  [part.reference, part.value, part.component, part.footprint ?? ""].some(
    (text) => text.toLowerCase().includes(search.trim().toLowerCase())
  )
