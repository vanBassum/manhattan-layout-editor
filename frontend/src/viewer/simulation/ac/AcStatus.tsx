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
import { IncompleteText } from "@/viewer/simulation/IncompleteText"
import { NoteList } from "@/viewer/simulation/NoteList"
import type { AcChannel, AcResult } from "@/viewer/simulation/ac/ac"
import { notesOf } from "@/viewer/simulation/ac/acCurves"

/** Whether all traces can be trusted, and how that was found out. */
export function AcStatus({
  result: { failed, traces, method, version },
  isIncomplete,
}: {
  result: AcResult
  /** Whether a channel looks at something that was not measured. */
  isIncomplete: boolean
}) {
  const total = traces?.values.length ?? 1
  const name =
    failed.length === 0
      ? isIncomplete
        ? "Incomplete"
        : "Valid"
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
                failed.length > 0
                  ? "bg-destructive"
                  : isIncomplete
                    ? "bg-warning"
                    : "bg-good"
              )}
            />
            {name}
          </Button>
        }
      />
      <PopoverContent align="start" className="gap-2">
        <PopoverTitle>Frequency response</PopoverTitle>
        {isIncomplete && <IncompleteText />}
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

/** What to know before reading the curves. */
export function AcNotes({
  result,
  gains,
}: {
  result: AcResult
  /** The channels that show their −3 dB points. */
  gains: AcChannel[]
}) {
  return <NoteList notes={notesOf(result, gains)} />
}
