import { useCallback, useMemo, useSyncExternalStore } from "react"

const prefix = "manhattan."
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  // The browser tells what another tab stored.
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

function parse<T>(text: string | null, fallback: T): T {
  try {
    return text === null ? fallback : (JSON.parse(text) as T)
  } catch {
    return fallback
  }
}

/**
 * Something this browser remembers, such as how wide a panel is. Everything that uses the same key sees the same
 * value. A change can be a function of what is stored at that moment.
 */
export function useStored<T>(key: string, fallback: T) {
  const text = useSyncExternalStore(subscribe, () =>
    localStorage.getItem(prefix + key)
  )
  const value = useMemo(() => parse(text, fallback), [text, fallback])

  const change = useCallback(
    (update: (current: T) => T) => {
      const current = parse(localStorage.getItem(prefix + key), fallback)
      localStorage.setItem(prefix + key, JSON.stringify(update(current)))
      listeners.forEach((listener) => listener())
    },
    [key, fallback]
  )
  return [value, change] as const
}
