import { Plus, X } from "lucide-react"

import { exactQuantity, parseQuantity, quantity } from "@/components/quantity"
import { IconButton } from "@/components/IconButton"
import { SelectMenu } from "@/components/SelectMenu"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ValueField } from "@/components/ValueField"
import { Choice } from "@/drafts/Choice"
import type { ProjectDraft } from "@/drafts/useDraft"
import { Field } from "@/viewer/panel/Field"
import { PanelSection } from "@/viewer/panel/PanelSection"
import {
  acTracesHelp,
  signalsHelp,
  startFromHelp,
  timeHelp,
} from "@/viewer/simulation/help"
import { AxisFields } from "@/viewer/simulation/sweep/AxisFields"
import { SignalFields } from "@/viewer/simulation/transient/SignalFields"
import {
  fieldsSweptBy,
  keyOfSource,
  noteOnTraces,
  type Signal,
  type TransientSetup,
} from "@/viewer/simulation/transient/transient"
import type { TransientState } from "@/viewer/simulation/transient/useTransientState"

interface Props {
  state: TransientState
  draft: ProjectDraft | null
}

/** How long and how closely the circuit is followed, what comes in, and what changes between the traces. */
export function TransientSections({ state, draft }: Props) {
  const { setup, transient, change, pending, isFresh } = state
  if (!transient || !setup) {
    return null
  }
  const isUnsaved = pending !== undefined
  const { signals, traces } = transient
  const activeTraces = transient.hasTraces === false ? null : traces
  const traceNote = noteOnTraces(activeTraces, signals)
  const isVerified = transient.isVerified !== false
  const { time } = setup
  /** Null is what fits the signals by itself. */
  const seconds = (
    name: string,
    value: number | null,
    automatic: number | undefined,
    onSet: (value: number | null) => void
  ) => (
    <Field name={name}>
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <ValueField
            label={name}
            value={value === null ? "" : exactQuantity(value, "s")}
            placeholder={
              automatic === undefined
                ? "Auto"
                : `Auto · ${quantity(automatic, "s")}`
            }
            isUnsaved={isUnsaved}
            accepts={(text) => text === "" || parseQuantity(text, "s") !== null}
            onSet={change && ((text) => onSet(parseQuantity(text, "s")))}
          />
        </div>
        <div className="w-7 shrink-0">
          {value !== null && automatic !== undefined && (
            <IconButton
              label={`${name} by itself`}
              size="icon-sm"
              className="text-muted-foreground"
              disabled={!change}
              onClick={() => onSet(null)}
            >
              <X />
            </IconButton>
          )}
        </div>
      </div>
    </Field>
  )
  const free = setup.sources.filter(
    (source) =>
      !signals.some((signal) => keyOfSource(signal) === keyOfSource(source))
  )
  const changeAt = (index: number, next: Signal[]) =>
    change?.({ signals: signals.flatMap((s, k) => (k === index ? next : [s])) })

  return (
    <>
      <PanelSection
        id="transient.signals"
        title="Signals"
        help={signalsHelp}
        badge={signals.length > 1 ? signals.length : undefined}
      >
        {signals.map((signal, k) => (
          <SignalFields
            key={keyOfSource(signal)}
            signal={signal}
            sources={setup.sources.filter(
              (source) =>
                keyOfSource(source) === keyOfSource(signal) ||
                free.includes(source)
            )}
            preview={previewOf(setup, signal)}
            swept={fieldsSweptBy(activeTraces, signal)}
            isUnsaved={isUnsaved}
            onChange={change && ((next) => changeAt(k, [next]))}
            onRemove={change && (() => changeAt(k, []))}
          />
        ))}
        {signals.length === 0 && (
          <p className="pb-1 text-muted-foreground">
            No source has a signal yet.
          </p>
        )}
        {free.length > 0 && (
          <SelectMenu
            label="Add a signal"
            value={null}
            options={free.map((source) => ({
              value: keyOfSource(source),
              name: source.subject,
              group:
                source.kind === "voltage"
                  ? "Voltage sources"
                  : "Current sources",
            }))}
            trigger={
              <Button
                variant="ghost"
                size="sm"
                disabled={!change}
                className="-ml-2 text-muted-foreground"
              >
                <Plus />
                Add a signal
              </Button>
            }
            onChange={
              change &&
              ((key) => {
                const source = free.find((each) => keyOfSource(each) === key)
                if (source) {
                  const { kind, subject, waveforms } = source
                  change({
                    signals: [
                      ...signals,
                      { kind, subject, waveform: waveforms[0] },
                    ],
                  })
                }
              })
            }
          />
        )}
        {signals.length > 0 && (
          <Field name="Before" help={startFromHelp}>
            <ToggleGroup
              aria-label="Before t = 0"
              variant="outline"
              className="w-full"
              disabled={!change}
              value={[transient.startFrom ?? "rest"]}
              onValueChange={([startFrom]) =>
                startFrom &&
                change?.({
                  startFrom: startFrom === "rest" ? "rest" : "firstLevel",
                })
              }
            >
              <ToggleGroupItem value="rest" className="flex-1">
                Rest
              </ToggleGroupItem>
              <ToggleGroupItem value="firstLevel" className="flex-1">
                First level
              </ToggleGroupItem>
            </ToggleGroup>
          </Field>
        )}
      </PanelSection>
      <PanelSection id="transient.time" title="Time" help={timeHelp.range}>
        {seconds("Stop", transient.stop ?? null, time?.stop, (stop) =>
          change?.({ stop })
        )}
        {seconds("Start", transient.start ?? 0, undefined, (start) =>
          change?.({ start: start ?? 0 })
        )}
        {seconds(
          "Max step",
          transient.maxStep ?? null,
          time?.maxStep,
          (maxStep) => change?.({ maxStep })
        )}
        <Field name="Method" help={timeHelp.method}>
          <ToggleGroup
            aria-label="Method"
            variant="outline"
            className="w-full py-1 pr-8"
            disabled={!change}
            value={[transient.method ?? "trapezoidal"]}
            onValueChange={([method]) =>
              method &&
              change?.({ method: method === "gear" ? "gear" : "trapezoidal" })
            }
          >
            <ToggleGroupItem value="trapezoidal" className="flex-1">
              Trapezoidal
            </ToggleGroupItem>
            <ToggleGroupItem value="gear" className="flex-1">
              Gear
            </ToggleGroupItem>
          </ToggleGroup>
        </Field>
        <Field name="Check" help={timeHelp.check}>
          <div className="flex items-center gap-2">
            <Switch
              aria-label="Accuracy check"
              checked={isVerified}
              disabled={!change}
              onCheckedChange={(next) => change?.({ isVerified: next })}
            />
            <span
              className={isVerified ? "text-muted-foreground" : "text-warning"}
            >
              {isVerified ? "Estimates the error" : "Off: no error is known"}
            </span>
          </div>
        </Field>
        <Choice pending={pending} draft={draft} />
        {!state.isStuck &&
          state.problems.map((problem) => (
            <p key={problem} className="text-destructive">
              {problem}
            </p>
          ))}
        {isFresh && !state.isStuck && time && (
          <p className="pt-1.5 text-xs text-muted-foreground">
            {sizeOf(time.steps ?? 0, setup.traces?.values.length ?? 1)}
          </p>
        )}
      </PanelSection>
      <PanelSection
        id="transient.traces"
        title="Traces"
        help={acTracesHelp}
        action={
          <Switch
            aria-label="Traces"
            className="mr-1.5"
            checked={transient.hasTraces !== false && traces != null}
            disabled={!change || !traces}
            onCheckedChange={(next) => change?.({ hasTraces: next })}
          />
        }
      >
        <AxisFields
          label="Traces"
          use="traces"
          axis={traces ?? null}
          options={setup.options}
          isUnsaved={isUnsaved}
          stepBefore={null}
          values={isFresh ? setup.traces?.values : undefined}
          onChange={change && ((traces) => change({ traces, hasTraces: true }))}
        />
        {traceNote && (
          <p className="pt-1 text-xs text-muted-foreground">{traceNote}</p>
        )}
      </PanelSection>
    </>
  )
}

/** As the last answer has it: while somebody types it stays, until there is a new one. */
function previewOf(
  { transient, previews }: TransientSetup,
  signal: Signal
): TransientSetup["previews"][number] | null {
  const index = transient.signals.findIndex(
    (other) => keyOfSource(other) === keyOfSource(signal)
  )
  return previews[index] ?? null
}

/** The simulator takes more of them where it has to. */
const sizeOf = (steps: number, traces: number) =>
  `${quantityOfSteps(steps)} steps or more` +
  (traces > 1 ? ` for each of ${traces} traces` : "")

const quantityOfSteps = (steps: number) =>
  Number(steps.toPrecision(2)).toLocaleString("en")
