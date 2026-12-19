import { ArrowRight } from "lucide-react"

import { Field } from "@/components/Field"
import { NumberField } from "@/components/NumberField"
import { quantity } from "@/components/quantity"
import { SelectMenu } from "@/components/SelectMenu"
import type { Supply, SupplyReading } from "@/bench/instruments/supplies"

interface Props {
  supply: Supply
  /** What its ends can be connected to. */
  terminals: string[]
  /** What it measured; null when it does not run, or when nothing could be measured. */
  reading: SupplyReading | null
  isUnsaved: boolean
  /** Null when it cannot be changed, such as on an older version. */
  onChange: ((supply: Supply) => void) | null
}

/**
 * What is on the panel of a DC source: what it is set to, where its ends are, and what it delivers. A voltage source
 * shows the current it delivers, a current source the voltage that driving it takes.
 */
export function SupplyPanel({
  supply,
  terminals,
  reading,
  isUnsaved,
  onChange,
}: Props) {
  const isVoltage = supply.kind === "voltage"
  const change =
    onChange && ((to: Partial<Supply>) => onChange({ ...supply, ...to }))
  const end = (name: string, which: "positive" | "negative") => {
    const other = which === "positive" ? supply.negative : supply.positive
    return (
      <Field name={name}>
        <SelectMenu
          label={`${name} of ${supply.name}`}
          value={supply[which]}
          options={terminals.map((terminal) => ({
            value: terminal,
            name: terminal,
            why: terminal === other ? "The other end is here" : undefined,
          }))}
          onChange={change && ((terminal) => change({ [which]: terminal }))}
        />
      </Field>
    )
  }
  return (
    <div className="flex flex-col gap-1 p-3 text-sm">
      <Field name={isVoltage ? "Voltage" : "Current"}>
        <NumberField
          label={`${isVoltage ? "Voltage" : "Current"} of ${supply.name}`}
          value={supply.value}
          unit={isVoltage ? "V" : "A"}
          isUnsaved={isUnsaved}
          onSet={change && ((value) => change({ value }))}
        />
      </Field>
      {isVoltage ? (
        <>
          {end("Positive", "positive")}
          {end("Negative", "negative")}
        </>
      ) : (
        <>
          {end("From", "negative")}
          {end("To", "positive")}
          <Field name="Direction">
            <span
              aria-label={`From ${supply.negative} to ${supply.positive}`}
              className="flex items-center gap-1.5"
            >
              {supply.negative}
              <ArrowRight className="size-3.5 text-muted-foreground" />
              {supply.positive}
            </span>
          </Field>
        </>
      )}
      <Field name={isVoltage ? "Delivers" : "Across"} isRight>
        <output
          aria-label={`${isVoltage ? "Current" : "Voltage"} of ${supply.name}`}
        >
          {reading
            ? quantity(
                isVoltage ? reading.amps : reading.volts,
                isVoltage ? "A" : "V"
              )
            : "—"}
        </output>
      </Field>
    </div>
  )
}
