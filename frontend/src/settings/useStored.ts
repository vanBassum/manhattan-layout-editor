import { useCallback, useMemo, useSyncExternalStore } from "react"

const prefix = "manhattan."
/** What the browser had no room for. It lasts as long as the page. */
const unstored = new Map<string, string>()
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

const read = (key: string) => unstored.get(key) ?? localStorage.getItem(key)

function write(key: string, text: string) {
  try {
    localStorage.setItem(key, text)
    unstored.delete(key)
  } catch {
    unstored.set(key, text)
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
 * @returns The value, how to change it, and whether it is still there when the page loads again: a browser can be full.
 */
export function useStored<T>(key: string, fallback: T) {
  const text = useSyncExternalStore(subscribe, () => read(prefix + key))
  const value = useMemo(() => parse(text, fallback), [text, fallback])

  const change = useCallback(
    (update: (current: T) => T) => {
      const current = parse(read(prefix + key), fallback)
      write(prefix + key, JSON.stringify(update(current)))
      listeners.forEach((listener) => listener())
    },
    [key, fallback]
  )
  return [value, change, !unstored.has(prefix + key)] as const
}
