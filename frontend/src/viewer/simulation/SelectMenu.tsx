import { ChevronDown } from "lucide-react"
import { Fragment } from "react"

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

interface Props<T extends string> {
  label: string
  value: T
  /** What it says when the value is not among the options. */
  fallback?: string
  /** Those of the same group come after each other. */
  options: { value: T; name: string; group?: string }[]
  /** Null when it cannot be changed. */
  onChange: ((value: T) => void) | null
}

/** A button with what is chosen, and the list to choose from. */
export function SelectMenu<T extends string>({
  label,
  value,
  fallback = value,
  options,
  onChange,
}: Props<T>) {
  const name = options.find((option) => option.value === value)?.name
  const groups = [...new Set(options.map(({ group }) => group))]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={!onChange}
        render={
          <Button
            variant="outline"
            aria-label={`${label}: ${name ?? fallback}`}
            className="w-full min-w-0 justify-between"
          >
            <span className="truncate">{name ?? fallback}</span>
            <ChevronDown className="text-muted-foreground" />
          </Button>
        }
      />
      <DropdownMenuContent className="max-h-80">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next: T) => onChange?.(next)}
        >
          {groups.map((group) => (
            <Fragment key={group ?? ""}>
              <DropdownMenuGroup>
                {group && <DropdownMenuLabel>{group}</DropdownMenuLabel>}
                {options
                  .filter((option) => option.group === group)
                  .map((option) => (
                    <DropdownMenuRadioItem
                      key={option.value}
                      value={option.value}
                      closeOnClick
                    >
                      {option.name}
                    </DropdownMenuRadioItem>
                  ))}
              </DropdownMenuGroup>
            </Fragment>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
