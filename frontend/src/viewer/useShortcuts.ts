import { useEffect } from "react"

interface Shortcuts {
  undo?: () => void
  redo?: () => void
  escape: () => void
}

/** The keys for the whole page. In a text field they keep their own meaning. */
export function useShortcuts({ undo, redo, escape }: Shortcuts) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.defaultPrevented) {
        return
      }
      const key = event.key.toLowerCase()
      if (key === "escape") {
        escape()
      } else if ((event.ctrlKey || event.metaKey) && "zy".includes(key)) {
        event.preventDefault()
        const step = key === "y" || event.shiftKey ? redo : undo
        step?.()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [undo, redo, escape])
}
