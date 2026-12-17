import { X } from "lucide-react"

import { MiniChart } from "@/chart/MiniChart"
import type { Schemas } from "@/api/client"
import { IconButton } from "@/components/IconButton"
import { exactQuantity, parseQuantity, quantity } from "@/components/quantity"
import { Overridden } from "@/components/Overridden"
import { SelectMenu } from "@/components/SelectMenu"
import { ValueField } from "@/components/ValueField"
import {
  fieldsOf,
  keyOfSource,
  unitOfSource,
  valueOf,
  waveformNames,
  withValue,
  type Signal,
  type SignalOption,
  type WaveformType,
} from "@/viewer/simulation/transient/transient"

interface Props {
  signal: Signal
  /** The sources that it can be on, its own too. */
  sources: SignalOption[]
  preview: Schemas["SignalPreview"] | null
  /** The fields that the traces set. */
  swept: string[]
  isUnsaved: boolean
  /** Null when it cannot be changed. */
  onChange: ((signal: Signal) => void) | null
  onRemove: (() => void) | null
}

const direct = "direct"

/** What one source does from t = 0, with a picture of it. */
export function SignalFields({
  signal,
  sources,
  preview,
  swept,
  isUnsaved,
  onChange,
  onRemove,
}: Props) {
  const { subject, waveform } = signal
  const option = sources.find(
    (source) => keyOfSource(source) === keyOfSource(signal)
  )
  return (
    <section
      aria-label={`Signal on ${subject}`}
      className="space-y-1 border-b py-2 first:pt-0 last:border-b-0"
    >
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <SelectMenu
            label="Source of the signal"
            value={keyOfSource(signal)}
            fallback={subject}
            options={sources.map((source) => ({
              value: keyOfSource(source),
              name: source.subject,
              group:
                source.kind === "voltage"
                  ? "Voltage sources"
                  : "Current sources",
            }))}
            onChange={
              onChange &&
              ((key) => {
                const chosen = sources.find(
                  (source) => keyOfSource(source) === key
                )
                if (chosen) {
                  const { kind, subject } = chosen
                  onChange({ kind, subject, waveform })
                }
              })
            }
          />
        </div>
        <div className="min-w-0 flex-1">
          <SelectMenu<WaveformType | typeof direct>
            label={`Signal on ${subject}`}
            value={waveform?.type ?? direct}
            options={[
              ...Object.entries(waveformNames).map(([value, name]) => ({
                value: value as WaveformType,
                name,
              })),
              { value: direct, name: "DC" },
            ]}
            onChange={
              onChange &&
              ((type) =>
                onChange({
                  ...signal,
                  waveform:
                    option?.waveforms.find((wave) => wave.type === type) ??
                    null,
                }))
            }
          />
        </div>
        <IconButton
          label={`Remove the signal on ${subject}`}
          size="icon-sm"
          className="text-muted-foreground"
          disabled={!onRemove}
          onClick={() => onRemove?.()}
        >
          <X />
        </IconButton>
      </div>
      {waveform ? (
        <>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1">
            {fieldsOf[waveform.type].map(({ key, name, label, unit }) => (
              <QuantityField
                key={key}
                name={name}
                label={`${label} of ${subject}`}
                isSwept={swept.includes(key)}
                value={valueOf(waveform, key)}
                unit={unit === "level" ? unitOfSource(signal) : unit}
                isUnsaved={isUnsaved}
                onSet={
                  onChange &&
                  ((value) =>
                    onChange({
                      ...signal,
                      waveform: withValue(waveform, key, value),
                    }))
                }
              />
            ))}
          </div>
          {preview && (
            <Preview
              name={subject}
              unit={unitOfSource(signal)}
              preview={preview}
            />
          )}
        </>
      ) : (
        option && (
          <p className="text-xs text-muted-foreground">
            It keeps its direct value of{" "}
            {quantity(option.rest, unitOfSource(signal))}.
          </p>
        )
      )}
    </section>
  )
}

/** A value as people write it, such as "200 ns" or "20k", with its name close in front of it. */
function QuantityField({
  name,
  label,
  isSwept,
  value,
  unit,
  isUnsaved,
  onSet,
}: {
  name: string
  label: string
  isSwept: boolean
  value: number
  unit: string
  isUnsaved: boolean
  onSet: ((value: number) => void) | null
}) {
  return (
    <div className="flex items-center gap-1">
      <span className="w-10 shrink-0 text-muted-foreground">{name}</span>
      <div className="min-w-0 flex-1">
        <Overridden by={isSwept ? "By traces" : null}>
          <ValueField
            label={label}
            value={exactQuantity(value, unit)}
            isUnsaved={isUnsaved}
            accepts={(text) => parseQuantity(text, unit) !== null}
            onSet={onSet && ((text) => onSet(parseQuantity(text, unit)!))}
          />
        </Overridden>
      </div>
    </div>
  )
}

/** Less of the width cannot be told from a vertical line. */
const visible = 1 / 120

/** The signal to scale. An edge that is too short to see is told, and never drawn longer. */
function Preview({
  name,
  unit,
  preview: { seconds, values, shortestEdge },
}: {
  name: string
  unit: string
  preview: Schemas["SignalPreview"]
}) {
  const isTooShort =
    shortestEdge !== null && shortestEdge < visible * (seconds.at(-1) ?? 0)
  return (
    <>
      <MiniChart
        name={name}
        unit={unit}
        x={{ name: "Time", unit: "s", values: seconds }}
        curves={[values]}
        point={null}
      />
      {isTooShort && (
        <p className="text-xs text-muted-foreground">
          To scale: an edge of {quantity(shortestEdge, "s")} is too short to see
          here.
        </p>
      )}
    </>
  )
}
