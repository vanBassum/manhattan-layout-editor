import { ExternalLink, TriangleAlert } from "lucide-react"

import { quantity } from "@/components/quantity"
import { Field } from "@/viewer/panel/Field"
import {
  kinds,
  shareOf,
  tooMuch,
  type LimitCheck,
  type LimitsView,
  type PartLimits,
} from "@/viewer/simulation/limits/limits"

interface Props {
  part: PartLimits
  limits: LimitsView
  /** Of this part, when there is a measurement. */
  checks: LimitCheck[]
  /** Of the air, in °C. */
  temperature: number | undefined
}

/** What there is to say about the limits of a part, apart from how much of them its readings use. */
export function LimitNotes({ part, limits, checks, temperature }: Props) {
  const set = limits.sets.find(({ name }) => name === part.set)?.set
  const exceeded = checks.filter(({ outcome }) => outcome === "exceeded")
  // The others are behind the readings that they are about.
  const unread = checks.filter(
    ({ reading, outcome }) => reading === null && outcome !== "exceeded"
  )
  const unknown = checks.filter(({ outcome }) => outcome === "unknown")
  return (
    <div className="mt-1 space-y-1 border-t pt-1.5">
      {unread.map((check) => (
        <Field key={check.kind} name={kinds[check.kind].symbol}>
          <span className="tabular-nums">
            {quantity(check.actual, check.unit)}{" "}
            <span className="text-muted-foreground">{shareOf(check)}</span>
          </span>
        </Field>
      ))}
      {exceeded.map((check) => (
        <Warning key={check.kind}>
          Too much {tooMuch(check, check)}
          {check.kind === "power" &&
            temperature !== undefined &&
            ` in air of ${temperature} °C`}
        </Warning>
      ))}
      {unknown.map(({ kind, reason }) => (
        <p key={kind} className="text-muted-foreground">
          Not certain for the {kinds[kind].name.toLowerCase()}. {reason}
        </p>
      ))}
      {part.warning && <Warning>{part.warning}</Warning>}
      {set ? (
        <>
          <p className="text-muted-foreground">
            Limits:{" "}
            {set.url ? (
              <a
                href={set.url}
                target="_blank"
                rel="noreferrer"
                className="text-primary underline-offset-2 hover:underline"
              >
                {set.source}
                <ExternalLink className="ml-0.5 inline size-3 align-[-1px]" />
              </a>
            ) : (
              set.source
            )}
          </p>
          {part.assumption && (
            <p className="text-muted-foreground">{part.assumption}</p>
          )}
          {part.notSet.length > 0 && (
            <p className="text-muted-foreground">
              Not checked: {part.notSet.map((k) => kinds[k].symbol).join(", ")}
            </p>
          )}
        </>
      ) : (
        !part.warning && <p className="text-muted-foreground">No limits set</p>
      )}
    </div>
  )
}

export function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex gap-1.5 text-warning">
      <TriangleAlert
        aria-label="Warning"
        className="mt-0.5 size-3.5 shrink-0"
      />
      <span className="min-w-0 flex-1 wrap-break-word">{children}</span>
    </p>
  )
}
