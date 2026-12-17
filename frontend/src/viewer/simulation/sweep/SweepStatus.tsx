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
import type { SweepResult } from "@/viewer/simulation/sweep/sweep"

/** Whether all of the curves can be trusted, and how that was found out. */
export function SweepStatus({
  result: { failed, columns, method, version },
}: {
  result: SweepResult
}) {
  const total = columns[0]?.values.length ?? 0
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
        <PopoverTitle>Parameter sweep</PopoverTitle>
        <p>
          The currents on every net add up at {total - failed.length} of {total}{" "}
          points.
        </p>
        {failed.length > 0 && (
          <p className="text-destructive">{failed[0].reason}</p>
        )}
        <div>
          <Field name="Version">{version}</Field>
          {method && (
            <>
              <Field name="Simulator">{method.simulator}</Field>
              <Field name="Worst">
                {quantity(method.balance.rest, "A")} left on{" "}
                {method.balance.net}; {quantity(method.balance.allowed, "A")} is
                allowed
              </Field>
            </>
          )}
        </div>
        <p className="text-muted-foreground">
          All parts have the same temperature, and nothing warms itself up. A
          circuit that runs away does not show here.
        </p>
      </PopoverContent>
    </Popover>
  )
}
