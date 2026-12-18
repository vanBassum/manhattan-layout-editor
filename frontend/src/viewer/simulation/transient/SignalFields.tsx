import { cn } from "cn"
import { Link, Unlink, X } from "lucide-react"
import { useState } from "react"

import { IconButton } from "@/components/IconButton"
import { Field } from "@/components/Field"
import { NumberField } from "@/components/NumberField"
import { quantity } from "@/components/quantity"
import { Overridden } from "@/components/Overridden"
import { SelectMenu } from "@/components/SelectMenu"
import {
  fieldsOf,
  keyOfSource,
  unitOfSource,
  valueOf,
  waveformNames,
  withValue,
  type Signal,
  type WaveformField,
  type SignalOption,
  type WaveformType,
} from "@/viewer/simulation/transient/transient"

interface Props {
  signal: Signal
  /** The sources that it can be on, its own too. */
  sources: SignalOption[]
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
  swept,
  isUnsaved,
  onChange,
  onRemove,
}: Props) {
  const { subject, waveform } = signal
  const option = sources.find(
    (source) => keyOfSource(source) === keyOfSource(signal)
  )
  const [isLinked, setIsLinked] = useState(true)
  const hasEdges = waveform?.type === "square" || waveform?.type === "pulse"
  /** Whether what is filled in for one edge counts for the other one too. */
  const areLinked = hasEdges && isLinked && waveform.rise === waveform.fall
  const change = (key: string, value: number) => {
    if (waveform) {
      const changed = withValue(waveform, key, value)
      onChange?.({
        ...signal,
        waveform:
          areLinked && (key === "rise" || key === "fall")
            ? withValue(changed, key === "rise" ? "fall" : "rise", value)
            : changed,
      })
    }
  }
  return (
    <section
      aria-label={`Signal on ${subject}`}
      className="space-y-1 border-b py-2 first:pt-0 last:border-b-0"
    >
      <Field
        name="Source"
        action={
          <IconButton
            label={`Remove the signal on ${subject}`}
            size="icon-xs"
            className="text-muted-foreground"
            disabled={!onRemove}
            onClick={() => onRemove?.()}
          >
            <X />
          </IconButton>
        }
      >
        <SelectMenu
          label="Source of the signal"
          value={keyOfSource(signal)}
          fallback={subject}
          options={sources.map((source) => ({
            value: keyOfSource(source),
            name: source.subject,
            group:
              source.kind === "voltage" ? "Voltage sources" : "Current sources",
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
      </Field>
      <Field name="Waveform">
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
                  option?.waveforms.find((wave) => wave.type === type) ?? null,
              }))
          }
        />
      </Field>
      {waveform ? (
        <>
          {fieldsOf[waveform.type].map(({ key, name, label, unit }) => (
            <Field key={key} name={name}>
              <div className="relative">
                {hasEdges && key === "fall" && (
                  <EdgeLink
                    isLinked={areLinked}
                    label={`Rise and fall of ${subject} are the same`}
                    onToggle={
                      onChange &&
                      (() => {
                        setIsLinked(!areLinked)
                        if (!areLinked) {
                          change("fall", waveform.rise)
                        }
                      })
                    }
                  />
                )}
                <Overridden by={swept.includes(key) ? "By sweep" : null}>
                  <NumberField
                    label={`${label} of ${subject}`}
                    value={valueOf(waveform, key)}
                    unit={unitOf(unit, signal)}
                    isUnsaved={isUnsaved}
                    onSet={onChange && ((value) => change(key, value))}
                  />
                </Overridden>
              </div>
            </Field>
          ))}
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

/** Between the two edges: whether they are one setting. */
function EdgeLink({
  isLinked,
  label,
  onToggle,
}: {
  isLinked: boolean
  label: string
  onToggle: (() => void) | null
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isLinked}
      title={isLinked ? "Rise and fall are the same" : "Each has its own"}
      disabled={!onToggle}
      className={cn(
        "absolute top-1/2 -left-3.5 -translate-y-1/2 rounded outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
        isLinked ? "text-primary" : "text-muted-foreground"
      )}
      onClick={() => onToggle?.()}
    >
      {isLinked ? <Link className="size-3" /> : <Unlink className="size-3" />}
    </button>
  )
}

/** In the unit of its source, which an amplitude gets as a peak value. */
function unitOf(unit: WaveformField["unit"], signal: Signal): string {
  switch (unit) {
    case "level":
      return unitOfSource(signal)
    case "peak":
      return `${unitOfSource(signal)}pk`
    default:
      return unit
  }
}
