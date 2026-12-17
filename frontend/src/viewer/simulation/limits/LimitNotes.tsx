import { ExternalLink, TriangleAlert } from "lucide-react"

import { usedOf } from "@/components/quantity"
import { Field } from "@/viewer/panel/Field"
import {
  isPeak,
  kinds,
  shareOf,
  type LimitCheck,
  type LimitsView,
  type PartLimits,
  type TransientLimitCheck,
} from "@/viewer/simulation/limits/limits"

interface Props {
  part: PartLimits
  limits: LimitsView
  /** Of this part, when there is a measurement. */
  checks: (LimitCheck | TransientLimitCheck)[]
  /** Whether the card stays: then there is room for all of them, and not only for what is too much or in doubt. */
  isOpen: boolean
  /** What the measurement is of. */
  about: string | null
}

/** How a part stands against what it can take. */
export function LimitNotes({ part, limits, checks, isOpen, about }: Props) {
  const set = limits.sets.find(({ name }) => name === part.set)?.set
  const exceeded = checks.filter(({ outcome }) => outcome === "exceeded")
  const others = checks.filter(({ outcome }) => outcome !== "exceeded")
  const unknown = checks.filter(({ outcome }) => outcome === "unknown")
  const isOverTime = checks.some((check) => "isAverage" in check)
  const notSet = part.notSet.filter((kind) => isOverTime || !isPeak(kind))
  if (!set && !part.warning && !isOpen) {
    return null
  }
  return (
    <div className="mt-1 space-y-1.5 border-t pt-1.5">
      {exceeded.map((check) => (
        <Exceeded key={check.kind} check={check} />
      ))}
      {isOpen && others.length > 0 && (
        <div className="*:min-h-5.5">
          {others.map((check) => (
            <Field key={check.kind} name={kinds[check.kind].symbol} isRight>
              {usedOf(check.actual, check.allowed, check.unit)}{" "}
              <span className="inline-block min-w-9 text-muted-foreground">
                {shareOf(check)}
                {check.outcome === "unknown" && " ?"}
              </span>
            </Field>
          ))}
        </div>
      )}
      {unknown.map(({ kind, reason }) => (
        <p key={kind} className="text-muted-foreground">
          Not certain for the {kinds[kind].name.toLowerCase()}. {reason}
        </p>
      ))}
      {part.warning && <Warning>{part.warning}</Warning>}
      {about && checks.length > 0 && (isOpen || exceeded.length > 0) && (
        <p className="text-muted-foreground">{about}</p>
      )}
      {isOpen && part.assumption && (
        <p className="text-muted-foreground">{part.assumption}</p>
      )}
      {isOpen && set && notSet.length > 0 && (
        <p className="text-muted-foreground">
          Not checked: {notSet.map((kind) => kinds[kind].symbol).join(", ")}
        </p>
      )}
      {set ? (
        set.url ? (
          <a
            href={set.url}
            target="_blank"
            rel="noreferrer"
            title={set.source}
            className="block text-primary underline-offset-2 hover:underline"
          >
            Datasheet
            <ExternalLink className="ml-1 inline size-3 align-[-1px]" />
          </a>
        ) : (
          <p className="text-muted-foreground">Limits: {set.source}</p>
        )
      ) : (
        !part.warning && <p className="text-muted-foreground">No limits set</p>
      )}
    </div>
  )
}

/** The bar is all that it gets, with a line at what is allowed of that. */
function Exceeded({ check }: { check: LimitCheck | TransientLimitCheck }) {
  const { kind, actual, allowed, unit } = check
  return (
    <div className="space-y-1">
      <p className="font-medium text-warning">
        {kinds[kind].name} limit exceeded
        {"isAverage" in check && check.isAverage && ", on average"}
      </p>
      <p className="flex justify-between gap-2 tabular-nums">
        {usedOf(actual, allowed, unit)}
        <span className="font-semibold text-warning">{shareOf(check)}</span>
      </p>
      <div
        aria-hidden
        className="relative my-1.5 h-1.5 rounded-full bg-warning-line"
      >
        <div
          className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
          style={{ left: `${(100 * allowed) / actual}%` }}
        />
      </div>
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
