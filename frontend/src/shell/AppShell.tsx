import { useState } from "react"
import { Outlet } from "react-router"

import { Header } from "@/shell/Header"
import { HeaderActionContext } from "@/shell/headerActionContext"
import { NavigationBar } from "@/shell/NavigationBar"

/**
 * What stays around every page: the logo in the corner, the bar on top and the menu on the left. The page fills the
 * rest. On a phone the menu lies at the bottom.
 */
export function AppShell() {
  const [actions, setActions] = useState<HTMLElement | null>(null)
  return (
    <div className="flex h-dvh flex-col bg-background">
      <div className="flex shrink-0">
        <div className="flex h-11 w-12 shrink-0 items-center justify-center border-r border-b bg-sidebar max-md:hidden">
          <img src="/icon.svg" alt="" className="size-6" />
        </div>
        <Header actionRef={setActions} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col-reverse md:flex-row">
        <NavigationBar />
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <HeaderActionContext value={actions}>
            <Outlet />
          </HeaderActionContext>
        </div>
      </div>
    </div>
  )
}
