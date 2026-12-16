import { cn } from "cn"
import { Check, X } from "lucide-react"
import type { ReactNode } from "react"

import type { Schemas } from "@/api/client"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Field } from "@/viewer/panel/Field"
import { quantity } from "@/viewer/simulation/quantity"

/** Failed: there is no answer from the backend. */
export type MeasurementState =
  Schemas["MeasurementStatus"] | "measuring" | "failed"

const looks: Record<MeasurementState, [name: string, dot: string]> = {
  measuring: ["Measuring", "bg-muted-foreground/40"],
  valid: ["Valid", "bg-good"],
  notMeasured: ["Not measured", "bg-muted-foreground"],
  invalid: ["Invalid", "bg-destructive"],
  failed: ["Failed", "bg-destructive"],
}

interface Props {
  state: MeasurementState
  /** Only of the circuit as it is now. */
  measurement: Schemas["OperatingPointView"] | undefined
  onMeasureAgain: () => void
}

/** Whether the readings can be trusted, and how that was found out. */
export function MeasurementStatus({
  state,
  measurement,
  onMeasureAgain,
}: Props) {
  const [name, dot] = looks[state]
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
            <span className={cn("size-2 rounded-full", dot)} />
            {name}
          </Button>
        }
      />
      <PopoverContent align="start" className="gap-2">
        <PopoverTitle>DC operating point</PopoverTitle>
        {measurement && <Explanation measurement={measurement} />}
        {(state === "invalid" || state === "failed") && (
          <Button
            variant="outline"
            className="self-start"
            onClick={onMeasureAgain}
          >
            Measure again
          </Button>
        )}
      </PopoverContent>
    </Popover>
  )
}

function Explanation({
  measurement: { status, version, temperature, trimmers, problem, method },
}: {
  measurement: Schemas["OperatingPointView"]
}) {
  return (
    <>
      <ul className="space-y-1">
        <Verdict isGood={status !== "notMeasured"}>Nothing is missing</Verdict>
        {status !== "notMeasured" && (
          <Verdict isGood={method !== null}>The circuit has a solution</Verdict>
        )}
        {method && (
          <Verdict isGood={status === "valid"}>
            The currents on every net add up
            <span className="block text-muted-foreground">
              At most {quantity(method.balance.rest, "A")} left, on{" "}
              {method.balance.net}; {quantity(method.balance.allowed, "A")} is
              allowed
            </span>
          </Verdict>
        )}
      </ul>
      {problem && <p className="text-destructive">{problem}</p>}
      <div>
        <Field name="Version">{version}</Field>
        <Field name="At">
          {[
            `${temperature} °C`,
            ...trimmers.map((t) => `${t.reference} ${t.percent} %`),
          ].join(", ")}
        </Field>
        {method && (
          <>
            <Field name="Simulator">{method.simulator}</Field>
            <Field name="Tolerance">
              {method.tolerances.relative},{" "}
              {quantity(method.tolerances.volts, "V")},{" "}
              {quantity(method.tolerances.amps, "A")}
            </Field>
          </>
        )}
      </div>
      <p className="text-muted-foreground">
        Oscillation and parts that warm up do not show here.
      </p>
    </>
  )
}

function Verdict({
  isGood,
  children,
}: {
  isGood: boolean
  children: ReactNode
}) {
  return (
    <li className="flex gap-2">
      {isGood ? (
        <Check aria-label="Yes" className="mt-0.5 size-3.5 text-good" />
      ) : (
        <X aria-label="No" className="mt-0.5 size-3.5 text-destructive" />
      )}
      <span className="flex-1">{children}</span>
    </li>
  )
}
