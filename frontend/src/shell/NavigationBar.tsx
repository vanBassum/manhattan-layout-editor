import { Settings } from "lucide-react"
import { useLocation } from "react-router"

import type { SettingsState } from "@/settings/SettingsPage"
import { AccountMenu } from "@/shell/AccountMenu"
import { BarLink } from "@/shell/BarLink"
import { useOpenProjects } from "@/shell/openProjects"
import { ProjectsButton } from "@/shell/ProjectsButton"
import { views } from "@/shell/views"

/**
 * The projects and the ways to look at one, with the settings and the account at the far end. On a phone it lies at the bottom.
 */
export function NavigationBar() {
  const { active } = useOpenProjects()
  const { pathname, search, state } = useLocation()
  const isInSettings = pathname === "/settings"

  return (
    <div className="flex shrink-0 items-center gap-1 border-t bg-card p-1.5 md:w-12 md:flex-col md:border-t-0 md:border-r md:pt-0">
      {/* With the gap under it as high as the tabs: the buttons start beside the page. */}
      <div className="flex h-[45px] items-center max-md:hidden">
        <img src="/icon.svg" alt="" className="size-6" />
      </div>
      <ProjectsButton />
      <nav aria-label="Views" className="flex gap-1 md:flex-col">
        {active &&
          views.map(({ path, name, icon: Icon }) => (
            <BarLink
              key={path}
              label={name}
              isCurrent={!isInSettings && path === active.view}
              // The version in the address stays the same.
              to={{
                pathname: `/projects/${active.projectId}/${path}`,
                search,
              }}
            >
              <Icon />
            </BarLink>
          ))}
      </nav>
      <div className="flex items-center gap-1 max-md:ml-auto md:mt-auto md:flex-col">
        <BarLink
          label="Settings"
          isCurrent={isInSettings}
          to="/settings"
          state={
            isInSettings
              ? state
              : ({ from: pathname + search } satisfies SettingsState)
          }
        >
          <Settings />
        </BarLink>
        <AccountMenu />
      </div>
    </div>
  )
}
