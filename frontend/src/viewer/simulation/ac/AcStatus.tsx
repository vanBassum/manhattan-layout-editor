import { cn } from "cn"

import { quantity } from "@/components/quantity"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Field } from "@/viewer/panel/Field"
import type { AcChannel, AcResult } from "@/viewer/simulation/ac/ac"
import { notesOf, type AcNote } from "@/viewer/simulation/ac/acCurves"

/** Whether all traces can be trusted, and how that was found out. */
export function AcStatus({
  result: { failed, traces, method, version },
}: {
  result: AcResult
}) {
  const total = traces?.values.length ?? 1
  const name =
    failed.length === 0
      ? "Valid"
      : failed.length === total
        ? "Failed"
        : `${failed.length} of ${total} failed`
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Measurement: ${name}`}
            className="font-normal text-muted-foreground"
          >
            <span
              className={cn(
                "size-2 rounded-full",
                failed.length === 0 ? "bg-good" : "bg-destructive"
              )}
            />
            {name}
          </Button>
        }
      />
      <PopoverContent align="start" className="gap-2">
        <PopoverTitle>Frequency response</PopoverTitle>
        <p>
          The operating point is right, every frequency has an answer, and the
          currents on every net add up, for {total - failed.length} of {total}{" "}
          {total === 1 ? "trace" : "traces"}.
        </p>
        <div>
          <Field name="Version">{version}</Field>
          {method && (
            <>
              <Field name="Simulator">{method.simulator}</Field>
              <Field name="Worst">
                {quantity(method.balance.rest, "A")} left on{" "}
                {method.balance.net} at {quantity(method.balance.hertz, "Hz")};{" "}
                {quantity(method.balance.allowed, "A")} is allowed
              </Field>
            </>
          )}
        </div>
        <p className="text-muted-foreground">
          It is about small signals. Clipping, distortion and whether the
          circuit oscillates do not show here.
        </p>
      </PopoverContent>
    </Popover>
  )
}

/** More does not read at a glance. */
const maxNotes = 4

const Note = ({ text, traces }: Pick<AcNote, "text" | "traces">) => (
  <>
    {traces && <strong className="font-medium">{traces}: </strong>}
    {text}
  </>
)

/** What to know before reading the curves. */
export function AcNotes({
  result,
  gains,
}: {
  result: AcResult
  /** The channels that show their −3 dB points. */
  gains: AcChannel[]
}) {
  const notes = notesOf(result, gains)
  return notes.length === 0 ? null : (
    <ul
      aria-label="Notes"
      className="shrink-0 border-b px-3 py-1.5 text-[13px] text-warning"
    >
      {notes.slice(0, maxNotes).map((note) => (
        <li
          key={note.text}
          className={cn(note.isFailure && "text-destructive")}
        >
          {note.alike.length === 0 ? (
            <Note {...note} />
          ) : (
            <details>
              <summary className="w-fit cursor-pointer rounded outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
                <Note {...note} />{" "}
                <span className="underline underline-offset-2">
                  {note.alike.length} more like this
                </span>
              </summary>
              <ul className="max-h-32 overflow-y-auto pl-4">
                {note.alike.map((other) => (
                  <li key={other.text}>
                    <Note {...other} />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </li>
      ))}
      {notes.length > maxNotes && <li>{notes.length - maxNotes} more</li>}
    </ul>
  )
}
