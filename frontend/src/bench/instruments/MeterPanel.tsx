import { TerminalPair } from "@/bench/instruments/TerminalPair"
import type { Meter, MeterReading } from "@/bench/instruments/meters"
import { Field } from "@/components/Field"
import { quantity } from "@/components/quantity"
import { InstrumentFace } from "@/bench/instruments/InstrumentFace"

interface Props {
  meter: Meter
  /** What its ends can be connected to. */
  terminals: string[]
  /** What it measured; null when it does not run, or when nothing could be measured. */
  reading: MeterReading | null
  /** Null when it cannot be changed, such as on an older version. */
  onChange: ((meter: Meter) => void) | null
}

/** What is on the panel of a multimeter: the direct voltage from − to +, and the terminals it is on. */
export function MeterPanel({ meter, terminals, reading, onChange }: Props) {
  const volts = reading?.volts
  return (
    <InstrumentFace
      readings={[
        {
          label: `Voltage of ${meter.name}`,
          text:
            volts === undefined || volts === null ? null : quantity(volts, "V"),
        },
      ]}
      terminals={
        <Field name="Terminals">
          <TerminalPair
            name={meter.name}
            positive={meter.positive}
            negative={meter.negative}
            terminals={terminals}
            onChange={onChange && ((ends) => onChange({ ...meter, ...ends }))}
          />
        </Field>
      }
    />
  )
}
