import { Grid2x2 } from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { DrawingName } from "@/viewer/design"
import { ToolButton } from "@/components/ToolButton"
import { useGridLines } from "@/viewer/useGridLines"

const choices = [2, 4, 5, 6, 8, 10]

export function GridMenu({ name }: { name: DrawingName }) {
  const [lines, changeLines] = useGridLines(name)
  const unit = name === "board" ? "mm" : "steps"
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<ToolButton name="Grid">{<Grid2x2 />}</ToolButton>}
      />
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Solid line every</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={lines}
            onValueChange={(value: number) => changeLines(() => value)}
          >
            {choices.map((choice) => (
              <DropdownMenuRadioItem key={choice} value={choice}>
                {choice} {unit}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
