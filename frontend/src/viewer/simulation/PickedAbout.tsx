import { X } from "lucide-react"

import { IconButton } from "@/components/IconButton"
import { Button } from "@/components/ui/button"

interface Props {
  /** Where the point is, such as "RV1 41 %, 75 °C". */
  text: string
  onShowInSchematic: () => void
  onLetGo: () => void
}

/** What can be done with a point that was picked in a graph. */
export function PickedAbout({ text, onShowInSchematic, onLetGo }: Props) {
  return (
    <>
      <span className="tabular-nums">{text}</span>
      <Button size="sm" variant="outline" onClick={onShowInSchematic}>
        Show in schematic
      </Button>
      <IconButton
        label="Let go of this point"
        size="icon-xs"
        className="text-muted-foreground"
        onClick={onLetGo}
      >
        <X />
      </IconButton>
    </>
  )
}
