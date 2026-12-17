import { useSyncExternalStore } from "react"

import { useTheme } from "@/settings/useTheme"

const query = "(prefers-color-scheme: dark)"

function subscribe(listener: () => void) {
  const media = window.matchMedia(query)
  media.addEventListener("change", listener)
  return () => media.removeEventListener("change", listener)
}

/** Whether the page is dark now. CSS knows this by itself; a canvas has to be told. */
export function useIsDark() {
  const [theme] = useTheme()
  const isSystemDark = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches
  )
  return theme === "system" ? isSystemDark : theme === "dark"
}
