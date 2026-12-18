import { Grid2x2 } from "lucide-react"

import { SelectMenu } from "@/components/SelectMenu"
import { ToolbarButton } from "@/components/Toolbar"
import type { DrawingName } from "@/viewer/design"
import { useGridLines } from "@/viewer/useGridLines"

const choices = [2, 4, 5, 6, 8, 10]

export function GridMenu({ name }: { name: DrawingName }) {
  const [lines, changeLines] = useGridLines(name)
  const unit = name === "board" ? "mm" : "steps"
  return (
    <SelectMenu
      label="Grid"
      value={`${lines}`}
      options={choices.map((choice) => ({
        value: `${choice}`,
        name: `${choice} ${unit}`,
        group: "Solid line every",
      }))}
      onChange={(next) => changeLines(() => Number(next))}
      align="end"
      trigger={<ToolbarButton name="Grid">{<Grid2x2 />}</ToolbarButton>}
    />
  )
}
