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
import type { TransientResult } from "@/viewer/simulation/transient/transient"
import { errorsOf } from "@/viewer/simulation/transient/transientCurves"

/** More do not read at a glance. */
const maxErrors = 5

/** Whether all traces can be trusted, about how large the error is, and how that was found out. */
export function TransientStatus({
  result,
  isIncomplete,
  isUnsettled,
}: {
  result: TransientResult
  /** Whether a channel looks at something that was not measured. */
  isIncomplete: boolean
  /** Whether a distortion that shows still changes. */
  isUnsettled: boolean
}) {
  const { failed, curves, method, transient, version } = result
  const total = curves.length
  const errors = errorsOf(result)
  const isPoor = curves.some((trace) =>
    trace.curves.some(({ accuracy }) => accuracy?.isPoor)
  )
  const isUnverified =
    transient.isVerified === false ||
    curves.some(({ notVerified }) => notVerified !== null)
  const name =
    failed.length === total
      ? "Failed"
      : failed.length > 0
        ? `${failed.length} of ${total} failed`
        : isIncomplete
          ? "Incomplete"
          : transient.isVerified === false
            ? "Accuracy not checked"
            : isUnverified
              ? "Accuracy not known"
              : isUnsettled
                ? "Not settled"
                : "Valid"
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={250}
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Measurement: ${name}`}
            className="min-w-0 font-normal text-muted-foreground"
          >
            <span
              className={cn(
                "size-2 shrink-0 rounded-full",
                failed.length > 0
                  ? "bg-destructive"
                  : isIncomplete || isPoor || isUnverified || isUnsettled
                    ? "bg-warning"
                    : "bg-good"
              )}
            />
            <span className="truncate">{name}</span>
          </Button>
        }
      />
      <PopoverContent align="start" className="gap-2">
        <PopoverTitle>{name}</PopoverTitle>
        {isIncomplete && <IncompleteText />}
        {isUnsettled && (
          <p className="text-warning">
            The distortion still changes from one half of the analysis window to
            the other. A later Stop shows where it ends.
          </p>
        )}
        <p>
          The circuit was followed to the end, the sources did what was asked,
          and the currents on every net add up, for {total - failed.length} of{" "}
          {total} {total === 1 ? "trace" : "traces"}.
        </p>
        {transient.isVerified === false ? (
          <p className="text-warning">
            The accuracy check is off, so nothing is known of the error.
          </p>
        ) : (
          errors.length > 0 && (
            <div>
              <p className="font-medium">How far the calculation can be off</p>
              <p className="pb-1 text-muted-foreground">
                Everything was calculated once more with half the steps. This is
                the largest difference of any value, at any moment:
              </p>
              {errors.slice(0, maxErrors).map(({ reading, unit, within }) => (
                <Field key={reading} name={reading} isRight>
                  ±{quantity(within, unit)}
                </Field>
              ))}
              {errors.length > maxErrors && (
                <p className="text-muted-foreground">
                  And {errors.length - maxErrors} more, all a smaller part of
                  their curve.
                </p>
              )}
              <p className="text-muted-foreground">
                {isPoor
                  ? "For some that is more than 1 % of the curve. A smaller Max step helps."
                  : "That is less than 1 % of each curve."}{" "}
                It is an estimate of the calculation and no guarantee. How well
                the models fit your parts is not in it.
              </p>
            </div>
          )
        )}
        <div>
          <Field name="Version">{version}</Field>
          <Field name="Steps">
            {stepsOf(result)}
            {curves.some(({ isSummary }) => isSummary) &&
              ". The graph has the lowest and the highest of every stretch. Zoom in for all of them."}
          </Field>
          {method && (
            <>
              <Field name="Simulator">{method.simulator}</Field>
              <Field name="Worst">
                {quantity(method.balance.rest, "A")} left on{" "}
                {method.balance.net} at {quantity(method.balance.seconds, "s")};{" "}
                {quantity(method.balance.allowed, "A")} is allowed
              </Field>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** Such as "2,034" or "2,034 to 5,120", as every trace has its own. */
function stepsOf({ curves }: TransientResult): string {
  const counts = curves.map(({ steps }) => steps).filter((steps) => steps > 0)
  const texts = [Math.min(...counts), Math.max(...counts)].map((count) =>
    count.toLocaleString("en")
  )
  return counts.length === 0 ? "0" : [...new Set(texts)].join(" to ")
}
