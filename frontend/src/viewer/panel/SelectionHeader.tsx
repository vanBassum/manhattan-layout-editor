import { X } from "lucide-react"

import { IconButton } from "@/components/IconButton"

interface Props {
  name: string
  description: string
  onClear: () => void
}

export function SelectionHeader({ name, description, onClear }: Props) {
  return (
    <div className="flex items-center gap-2 pb-2 pl-1.5">
      <h2 className="truncate text-sm font-semibold">{name}</h2>
      <span className="min-w-0 flex-1 truncate text-muted-foreground">
        {description}
      </span>
      <IconButton
        label="Clear selection"
        hint="Clear selection (Esc)"
        size="icon-sm"
        onClick={onClear}
      >
        <X />
      </IconButton>
    </div>
  )
}
