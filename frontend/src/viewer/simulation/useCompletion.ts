import { useEffect, useEffectEvent, useRef } from "react"

/**
 * Goes on by itself with a measurement that somebody asked for, when they look at something else in the same circuit that
 * was not measured yet.
 * @param isMissing Whether something is missing in the result.
 * @param isReady Whether the rest can be measured now: the result still counts, and nothing runs.
 * @param wanted All that is looked at, as text.
 */
export function useCompletion(
  isMissing: boolean,
  isReady: boolean,
  wanted: string,
  start: (() => void) | null
) {
  // When that fails it says why, and Run tries again. So it is asked once, for as long as it is missing.
  const askedFor = useRef<string>(null)
  const complete = useEffectEvent(() => {
    if (askedFor.current !== wanted) {
      askedFor.current = wanted
      start?.()
    }
  })
  useEffect(() => {
    if (!isMissing) {
      askedFor.current = null
    } else if (isReady) {
      complete()
    }
  }, [isMissing, isReady, wanted])
}
