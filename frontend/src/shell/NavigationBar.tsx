import { cn } from "cn"
import { Link, useLocation } from "react-router"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { SettingsMenu } from "@/shell/SettingsMenu"
import { useCurrentView, views } from "@/shell/views"

/** The ways to look at the project, with the settings at the far end. On a phone it lies at the bottom. */
export function NavigationBar() {
  const current = useCurrentView()
  // The version in the address stays the same.
  const { search } = useLocation()

  return (
    <div className="flex shrink-0 items-center gap-1 border-t bg-card p-1.5 md:w-12 md:flex-col md:border-t-0 md:border-r">
      <nav aria-label="Views" className="flex gap-1 md:flex-col">
        {current &&
          views.map(({ path, name, icon: Icon }) => (
            <Tooltip key={path}>
              <TooltipTrigger
                render={
                  <Link
                    to={{
                      pathname: `/projects/${current.projectId}/${path}`,
                      search,
                    }}
                    aria-label={name}
                    aria-current={path === current.view ? "page" : undefined}
                  />
                }
                className={cn(
                  "flex size-9 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 [&_svg]:size-5",
                  path === current.view &&
                    "bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground"
                )}
              >
                <Icon />
              </TooltipTrigger>
              <TooltipContent side="right">{name}</TooltipContent>
            </Tooltip>
          ))}
      </nav>
      <div className="max-md:ml-auto md:mt-auto">
        <SettingsMenu />
      </div>
    </div>
  )
}
