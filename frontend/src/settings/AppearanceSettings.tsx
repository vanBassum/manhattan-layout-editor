import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useTheme, type Theme } from "@/settings/useTheme"

const themes: [Theme, string, LucideIcon][] = [
  ["dark", "Dark", Moon],
  ["light", "Light", Sun],
  ["system", "System", Monitor],
]

export function AppearanceSettings() {
  const [theme, changeTheme] = useTheme()
  return (
    <ToggleGroup
      aria-label="Colours"
      variant="outline"
      value={[theme]}
      onValueChange={(value) => {
        const [chosen] = value as Theme[]
        // Pressing the one that is on would turn it off; there is always one.
        if (chosen) {
          changeTheme(() => chosen)
        }
      }}
    >
      {themes.map(([value, name, Icon]) => (
        <ToggleGroupItem
          key={value}
          value={value}
          className="aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground"
        >
          <Icon />
          {name}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
