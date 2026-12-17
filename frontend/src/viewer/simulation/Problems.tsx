import type { Schemas } from "@/api/client"
import { ListButton } from "@/viewer/panel/ListButton"

/** What has to be known or done before there are readings. The sections for sources and trimmers say it themselves. */
export function Problems({
  measurement: { problem, missing },
  onShow,
}: {
  measurement: Schemas["OperatingPointView"]
  /** Shows a part. */
  onShow: (reference: string) => void
}) {
  const others = missing.filter(
    ({ kind }) => kind !== "source" && kind !== "trimmer"
  )
  if (!problem && others.length === 0) {
    return null
  }
  return (
    <div className="border-b px-2 py-1.5 text-[13px]">
      {problem && <p className="px-1.5 py-1 text-destructive">{problem}</p>}
      <ul>
        {others.map(({ kind, subject, message }) => {
          // A model is of a value, which is nothing in the drawing.
          const part = kind === "model" ? null : subject
          return (
            <li key={message}>
              <ListButton
                disabled={part === null}
                onClick={() => part !== null && onShow(part)}
              >
                {message}
              </ListButton>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
