import type { ReactNode } from "react"

import type { Schemas } from "@/api/client"
import { SelectMenu } from "@/components/SelectMenu"
import { exactQuantity, parseQuantity, quantity } from "@/components/quantity"
import { ValueField } from "@/components/ValueField"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Choice } from "@/drafts/Choice"
import type { ProjectDraft } from "@/drafts/useDraft"
import { Field } from "@/viewer/panel/Field"
import { PanelSection } from "@/viewer/panel/PanelSection"
import type { AcState } from "@/viewer/simulation/ac/useAcState"
import {
  acTracesHelp,
  excitationHelp,
  frequencyHelp,
} from "@/viewer/simulation/help"
import { NumberField } from "@/viewer/simulation/NumberField"
import { AxisFields } from "@/viewer/simulation/sweep/AxisFields"

interface Props {
  state: AcState
  draft: ProjectDraft | null
}

const keyOfSource = (source: { kind: string; subject: string }) =>
  `${source.kind} ${source.subject}`

/** Which frequencies, where the signal comes in, and what changes between the traces. */
export function AcSections({ state, draft }: Props) {
  const { setup, ac, change, pending, isFresh } = state
  if (!ac || !setup) {
    return null
  }
  const isUnsaved = pending !== undefined
  const { excitation, traces } = ac
  const isLog = ac.isLogarithmic !== false
  const number = (
    label: string,
    value: number,
    unit: string,
    onSet: (value: number) => void
  ): ReactNode => (
    <NumberField
      label={label}
      value={value}
      unit={unit}
      isUnsaved={isUnsaved}
      onSet={change && onSet}
    />
  )
  /** As people write it, such as "100 MHz" or "20k". */
  const frequency = (
    label: string,
    value: number,
    onSet: (value: number) => void
  ): ReactNode => (
    // As wide as the fields that have their unit behind them.
    <div className="mr-6">
      <ValueField
        label={label}
        value={exactQuantity(value, "Hz")}
        isUnsaved={isUnsaved}
        accepts={(text) => parseQuantity(text, "Hz") !== null}
        onSet={change && ((text) => onSet(parseQuantity(text, "Hz")!))}
      />
    </div>
  )
  return (
    <>
      <PanelSection
        id="ac.frequencies"
        title="Frequencies"
        help={frequencyHelp.range}
      >
        <Field name="From">
          {frequency("Lowest frequency", ac.from, (from) => change?.({ from }))}
        </Field>
        <Field name="To">
          {frequency("Highest frequency", ac.to, (to) => change?.({ to }))}
        </Field>
        <Field name="Spacing">
          <ToggleGroup
            aria-label="Spacing"
            variant="outline"
            className="w-full py-1 pr-6"
            disabled={!change}
            value={[isLog ? "log" : "linear"]}
            onValueChange={([next]) =>
              next && change?.({ isLogarithmic: next === "log" })
            }
          >
            <ToggleGroupItem value="log" className="flex-1">
              Logarithmic
            </ToggleGroupItem>
            <ToggleGroupItem value="linear" className="flex-1">
              Linear
            </ToggleGroupItem>
          </ToggleGroup>
        </Field>
        <Field name="Points" help={frequencyHelp.points}>
          <div className="mr-6">
            {number("Points", ac.points, "", (points) => change?.({ points }))}
          </div>
        </Field>
        <Choice pending={pending} draft={draft} />
        {!state.isStuck &&
          state.problems.map((problem) => (
            <p key={problem} className="text-destructive">
              {problem}
            </p>
          ))}
        {isFresh && !state.isStuck && setup.frequencies !== null && (
          <p className="pt-1.5 text-xs text-muted-foreground">
            {sizeOf(setup.frequencies, setup.traces?.values.length ?? 1)}
            {isLog && `, ${ac.points} per decade`}
          </p>
        )}
      </PanelSection>
      <PanelSection id="ac.excitation" title="AC signal" help={excitationHelp}>
        <Field name="Source">
          <div className="mr-6 py-1">
            <SelectMenu
              label="Source of the signal"
              value={excitation ? keyOfSource(excitation) : null}
              fallback={excitation?.subject ?? "Choose"}
              options={setup.excitations.map((source) => ({
                value: keyOfSource(source),
                name: source.subject,
                group:
                  source.kind === "voltage"
                    ? "Voltage sources"
                    : "Current sources",
              }))}
              onChange={
                change &&
                ((key) => {
                  const chosen = setup.excitations.find(
                    (source) => keyOfSource(source) === key
                  )
                  if (chosen) {
                    change({ excitation: { ...excitation, ...chosen } })
                  }
                })
              }
            />
          </div>
        </Field>
        {excitation && (
          <>
            <Field name="Amplitude">
              {number(
                "AC amplitude",
                excitation.amplitude ?? 1,
                excitation.kind === "voltage" ? "V" : "A",
                (amplitude) =>
                  change?.({ excitation: { ...excitation, amplitude } })
              )}
            </Field>
            <Field name="Phase">
              {number("AC phase", excitation.phase ?? 0, "°", (phase) =>
                change?.({ excitation: { ...excitation, phase } })
              )}
            </Field>
            <p className="pt-1.5 text-xs text-muted-foreground">
              {biasOf(excitation, setup.bench)}
            </p>
          </>
        )}
      </PanelSection>
      <PanelSection
        id="ac.traces"
        title="Traces"
        help={acTracesHelp}
        action={
          <Switch
            aria-label="Traces"
            className="mr-1.5"
            checked={ac.hasTraces !== false && traces != null}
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
      </PanelSection>
    </>
  )
}

/** What the signal comes on top of. It stays as it is. */
function biasOf(
  { kind, subject }: Schemas["ExcitationData"],
  { sources }: Schemas["BenchView"]
): string {
  const source = sources.find(({ net }) => net === subject)
  return kind === "voltage" && source
    ? `On top of the ${quantity(source.volts, "V")} DC of ${subject}.`
    : `On top of the direct current of ${subject}.`
}

const sizeOf = (frequencies: number, traces: number) =>
  traces > 1
    ? `${frequencies} frequencies × ${traces} traces = ${frequencies * traces} points`
    : `${frequencies} frequencies`
