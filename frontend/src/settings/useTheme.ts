import { useLayoutEffect } from "react"

import { useStored } from "@/settings/useStored"

/** Light or dark, or whatever the computer is set to. */
export type Theme = "system" | "light" | "dark"

export const useTheme = () => useStored<Theme>("theme", "system")

/** Gives the page its colours; index.css has them. */
export function useApplyTheme() {
  const [theme] = useTheme()
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
}
