import { cn } from "cn"
import { Link, Unlink, X } from "lucide-react"
import { useState } from "react"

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
          <div className="grid grid-cols-2 gap-x-4 gap-y-1">
            {fieldsOf[waveform.type].map(({ key, name, label, unit }) => (
              <div key={key} className="relative">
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
                <QuantityField
                  name={name}
                  label={`${label} of ${subject}`}
                  isSwept={swept.includes(key)}
                  value={valueOf(waveform, key)}
                  unit={unit === "level" ? unitOfSource(signal) : unit}
                  isUnsaved={isUnsaved}
                  onSet={onChange && ((value) => change(key, value))}
                />
              </div>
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
        <Overridden by={isSwept ? "By sweep" : null}>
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
