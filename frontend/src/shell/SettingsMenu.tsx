import { Settings } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useTheme, type Theme } from "@/settings/useTheme"

const themes: [Theme, string][] = [
  ["system", "Same as the computer"],
  ["light", "Light"],
  ["dark", "Dark"],
]

export function SettingsMenu() {
  const [theme, changeTheme] = useTheme()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            aria-label="Settings"
            className="size-9 text-muted-foreground [&_svg]:size-5!"
          />
        }
      >
        <Settings />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="end" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Colours</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={theme}
            onValueChange={(value: Theme) => changeTheme(() => value)}
          >
            {themes.map(([value, name]) => (
              <DropdownMenuRadioItem key={value} value={value}>
                {name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
