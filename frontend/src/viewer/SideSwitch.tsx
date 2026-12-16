import { cn } from "cn"
import { Link, useLocation } from "react-router"

import type { Side } from "@/viewer/design"

const sides: [Side, string][] = [
  ["schematic", "Schematic"],
  ["board", "Board"],
]

export function SideSwitch({ side }: { side: Side }) {
  // The version in the address stays the same.
  const { search } = useLocation()

  return (
    <nav className="flex rounded-lg bg-muted p-[3px] text-xs font-medium">
      {sides.map(([to, name]) => (
        <Link
          key={to}
          to={{ pathname: `../${to}`, search }}
          relative="path"
          aria-current={to === side ? "page" : undefined}
          className={cn(
            "rounded-md px-2.5 py-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
            to === side && "bg-background text-foreground dark:bg-input/60"
          )}
        >
          {name}
        </Link>
      ))}
    </nav>
  )
}
