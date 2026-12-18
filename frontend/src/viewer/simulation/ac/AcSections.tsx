import type { ReactNode } from "react"

import type { Schemas } from "@/api/client"
import { SelectMenu } from "@/components/SelectMenu"
import { exactQuantity, parseQuantity, quantity } from "@/components/quantity"
import { ValueField } from "@/components/ValueField"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Choice } from "@/drafts/Choice"
import type { ProjectDraft } from "@/drafts/useDraft"
import { Field } from "@/components/Field"
import { PanelSection } from "@/components/PanelSection"
import type { AcState } from "@/viewer/simulation/ac/useAcState"
import {
  parameterSweepHelp,
  excitationHelp,
  frequencyHelp,
} from "@/viewer/simulation/help"
import { NumberField } from "@/components/NumberField"
import { ParameterSweep } from "@/viewer/simulation/sweep/ParameterSweep"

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
    <ValueField
      label={label}
      value={exactQuantity(value, "Hz")}
      isUnsaved={isUnsaved}
      accepts={(text) => parseQuantity(text, "Hz") !== null}
      onSet={change && ((text) => onSet(parseQuantity(text, "Hz")!))}
    />
  )
  return (
    <>
      <PanelSection
        id="ac.frequencies"
        title="Frequencies"
        help={frequencyHelp.range}
        summary={`${quantity(ac.from, "Hz")} – ${quantity(ac.to, "Hz")}`}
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
            className="w-full"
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
          {number("Points", ac.points, "", (points) => change?.({ points }))}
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
      <PanelSection
        id="ac.excitation"
        title="AC signal"
        help={excitationHelp}
        summary={
          excitation
            ? `${excitation.subject} · ${quantity(
                excitation.amplitude ?? 1,
                excitation.kind === "voltage" ? "V" : "A"
              )}`
            : undefined
        }
      >
        <Field name="Source">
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
      <ParameterSweep
        id="ac.sweep"
        help={parameterSweepHelp}
        axis={traces ?? null}
        isEnabled={ac.hasTraces !== false}
        options={setup.options}
        isUnsaved={isUnsaved}
        values={isFresh ? setup.traces?.values : undefined}
        onChange={change}
      />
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
