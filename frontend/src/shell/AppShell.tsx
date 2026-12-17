import { useState } from "react"
import { Outlet } from "react-router"

import { Header } from "@/shell/Header"
import { HeaderActionContext } from "@/shell/headerActionContext"
import { NavigationBar } from "@/shell/NavigationBar"

/** What stays around every page: the ways to look at a project beside it, from top to bottom, and the open ones above it. */
export function AppShell() {
  const [actions, setActions] = useState<HTMLElement | null>(null)
  return (
    <div className="flex h-dvh flex-col-reverse md:flex-row">
      <NavigationBar />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Header actionRef={setActions} />
        <div className="min-h-0 flex-1 overflow-y-auto">
          <HeaderActionContext value={actions}>
            <Outlet />
          </HeaderActionContext>
        </div>
      </div>
    </div>
  )
}
