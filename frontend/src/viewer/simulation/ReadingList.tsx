import { cn } from "cn"
import { Fragment } from "react"

import { Field } from "@/viewer/panel/Field"
import { shareOf, type LimitCheck } from "@/viewer/simulation/limits/limits"
import { Reading } from "@/viewer/simulation/Reading"
import { textOf, type Thing } from "@/viewer/simulation/readings"

interface Props {
  things: Thing[]
  /** What those can take. */
  checks: LimitCheck[]
  isFresh: boolean
}

/** Every reading of a part or a net on a line of its own. */
export function ReadingList({ things, checks, isFresh }: Props) {
  return things.map(({ group, name, part, readings }) => (
    <Fragment key={`${group} ${name}`}>
      {part !== null && name !== part && (
        <p className="pt-1 font-medium">{name}</p>
      )}
      {readings.map((reading) => (
        <Field key={reading.name} name={reading.label}>
          <Reading text={textOf(reading)} isFresh={isFresh} />
          {isFresh && (
            <Share checks={checks.filter((c) => c.reading === reading.name)} />
          )}
        </Field>
      ))}
    </Fragment>
  ))
}

/** How much of its limit a reading uses. With more than one limit, that of which the most is used. */
function Share({ checks }: { checks: LimitCheck[] }) {
  // What is the other way around uses nothing of its limit.
  if (checks.every(({ actual }) => actual === 0)) {
    return null
  }
  const most = checks.reduce((a, b) =>
    (b.share ?? Infinity) > (a.share ?? Infinity) ? b : a
  )
  return (
    <span
      className={cn(
        "ml-1 whitespace-nowrap tabular-nums",
        most.outcome === "exceeded" ? "text-warning" : "text-muted-foreground"
      )}
    >
      {shareOf(most)}
      {most.outcome === "unknown" && " ?"}
    </span>
  )
}
