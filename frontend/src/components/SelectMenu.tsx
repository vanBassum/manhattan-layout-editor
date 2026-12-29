import { Combobox } from "@base-ui/react/combobox"
import { Check, ChevronDown, Search } from "lucide-react"
import type { ReactElement, ReactNode } from "react"

import { Button } from "@/components/ui/button"

export interface SelectOption<T extends string> {
  value: T
  name: string
  /** Options of the same group come after each other. */
  group?: string
  /** Before the name. */
  icon?: ReactNode
  /** Why it cannot be chosen now: then it is grey, with this beside it. */
  why?: string
  /** What choosing it does besides, such as "Swaps the ends": beside it, in small grey. It can be chosen. */
  hint?: string
}

interface Props<T extends string> {
  label: string
  /** Null when nothing is chosen: then it is a list to add something from. */
  value: T | null
  /** What it says when the value is not among the options. */
  fallback?: string
  options: SelectOption<T>[]
  /** Null when it cannot be changed. */
  onChange: ((value: T) => void) | null
  /** In place of the button with what is chosen. */
  trigger?: ReactElement
  align?: "start" | "end"
}

/** A list to choose from, by looking or by typing. Every list of choices in the application is one of these. */
export function SelectMenu<T extends string>({
  label,
  value,
  fallback = value ?? "",
  options,
  onChange,
  trigger,
  align = "start",
}: Props<T>) {
  const chosen = options.find((option) => option.value === value) ?? null
  const name = chosen?.name ?? fallback
  const groups = [...new Set(options.map(({ group }) => group))].map(
    (group) => ({
      value: group ?? "",
      items: options.filter((option) => option.group === group),
    })
  )
  return (
    <Combobox.Root
      items={groups}
      value={chosen}
      onValueChange={(next: SelectOption<T> | null) =>
        next && onChange?.(next.value)
      }
      isItemEqualToValue={(a, b) => a?.value === b?.value}
      itemToStringLabel={(option) => option?.name ?? ""}
      filter={matches}
      autoHighlight
      disabled={!onChange}
    >
      <Combobox.Trigger
        aria-label={trigger ? label : `${label}: ${name}`}
        render={
          trigger ?? (
            <Button
              data-slot="select"
              variant="outline"
              className="w-full min-w-0 justify-between"
            >
              <span className="truncate">{name}</span>
              <ChevronDown className="text-muted-foreground" />
            </Button>
          )
        }
      />
      <Combobox.Portal>
        <Combobox.Positioner
          align={align}
          sideOffset={4}
          className="isolate z-50 outline-none"
        >
          <Combobox.Popup
            aria-label={label}
            className="flex max-h-[min(22rem,var(--available-height))] w-(--anchor-width) min-w-48 origin-(--transform-origin) flex-col overflow-hidden rounded-lg bg-popover text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
          >
            <div className="flex shrink-0 items-center gap-2 border-b px-2.5">
              <Search className="size-3.5 shrink-0 text-muted-foreground" />
              <Combobox.Input
                aria-label={`Search ${label}`}
                placeholder="Search"
                className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground md:text-xs"
              />
            </div>
            <Combobox.Empty className="px-2.5 py-2 text-muted-foreground empty:hidden">
              Nothing found
            </Combobox.Empty>
            <Combobox.List className="min-h-0 overflow-y-auto p-1 empty:hidden">
              {(group: (typeof groups)[number]) => (
                <Combobox.Group key={group.value} items={group.items}>
                  {group.value !== "" && (
                    <Combobox.GroupLabel className="px-2 py-1.5 text-muted-foreground">
                      {group.value}
                    </Combobox.GroupLabel>
                  )}
                  <Combobox.Collection>
                    {(option: SelectOption<T>) => (
                      <Combobox.Item
                        key={option.value}
                        value={option}
                        disabled={option.why !== undefined}
                        className="flex min-h-7 cursor-default items-center gap-2 rounded-md px-2 py-1.5 outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:text-muted-foreground"
                      >
                        {option.icon}
                        <span className="min-w-0 flex-1">{option.name}</span>
                        {(option.why ?? option.hint) && (
                          <span className="text-2xs text-muted-foreground">
                            {option.why ?? option.hint}
                          </span>
                        )}
                        <Combobox.ItemIndicator>
                          <Check className="size-3.5" />
                        </Combobox.ItemIndicator>
                      </Combobox.Item>
                    )}
                  </Combobox.Collection>
                </Combobox.Group>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}

/** Every word that is typed is somewhere in its name or its group, so "tran q2" finds Ic(Q2) among the transistors. */
function matches({ name, group = "" }: SelectOption<string>, typed: string) {
  const text = `${name} ${group}`.toLowerCase()
  return typed
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word))
}
