import { ChevronDown } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const name = "DC operating point"

/** Which instrument measures. The settings under it stay the same for all of them. */
export function AnalysisMenu() {
  return (
    <div className="border-b p-2">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              aria-label={`Analysis: ${name}`}
              className="w-full justify-between"
            >
              {name}
              <ChevronDown className="text-muted-foreground" />
            </Button>
          }
        />
        <DropdownMenuContent>
          <DropdownMenuRadioGroup value={name}>
            <DropdownMenuRadioItem value={name}>{name}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
