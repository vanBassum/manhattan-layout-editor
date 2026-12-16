import { useEffect, useState, type RefObject } from "react"

export interface Size {
  width: number
  height: number
}

/** The size of an element, also when it changes. Null until it is known. */
export function useElementSize(ref: RefObject<Element | null>): Size | null {
  const [size, setSize] = useState<Size | null>(null)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize(width > 0 && height > 0 ? { width, height } : null)
    })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [ref])

  return size
}
