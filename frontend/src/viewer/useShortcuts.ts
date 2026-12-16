import { useEffect } from "react"

interface Shortcuts {
  undo?: () => void
  redo?: () => void
  escape: () => void
  fit?: () => void
}

/** Where the keys have a meaning of their own. */
const busy = "input:not([type=range]), textarea, [role=menu], [role=dialog]"

/** The keys for the whole page. */
export function useShortcuts({ undo, redo, escape, fit }: Shortcuts) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const isBusy =
        event.target instanceof Element && event.target.closest(busy)
      if (isBusy || event.defaultPrevented) {
        return
      }
      const key = event.key.toLowerCase()
      const withControl = event.ctrlKey || event.metaKey
      if (key === "escape") {
        escape()
      } else if (key === "f" && !withControl) {
        fit?.()
      } else if (withControl && "zy".includes(key)) {
        event.preventDefault()
        const step = key === "y" || event.shiftKey ? redo : undo
        step?.()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [undo, redo, escape, fit])
}
