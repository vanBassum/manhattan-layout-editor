import { Outlet } from "react-router"

import { Header } from "@/shell/Header"
import { NavigationBar } from "@/shell/NavigationBar"

/** What stays around every page: the open projects above it and the ways to look at them beside it. */
export function AppShell() {
  return (
    <div className="flex h-dvh flex-col">
      <Header />
      <div className="flex min-h-0 flex-1 flex-col-reverse md:flex-row">
        <NavigationBar />
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
