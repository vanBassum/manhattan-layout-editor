import type { Help } from "@/components/HelpHint"
import { quantity } from "@/components/quantity"
import { SelectMenu } from "@/components/SelectMenu"
import { NumberField } from "@/components/NumberField"
import { Choice } from "@/drafts/Choice"
import type { ProjectDraft } from "@/drafts/useDraft"
import { Field } from "@/components/Field"
import { PanelSection } from "@/components/PanelSection"
import { spectrumHelp } from "@/viewer/simulation/help"
import {
  binsToTellApart,
  windowNames,
  type WindowName,
} from "@/viewer/simulation/transient/spectrum/spectrum"
import type { TransientState } from "@/viewer/simulation/transient/useTransientState"

const auto = "auto"

/** Which part of the measurement the spectrum is of. What is left empty is chosen by itself. */
export function SpectrumSection({
  state: { setup, spectrum, changeSpectrum, pendingSpectrum },
  draft,
}: {
  state: TransientState
  draft: ProjectDraft | null
}) {
  if (!setup || !spectrum) {
    return null
  }
  const { stretch } = setup.spectrum
  const spacing = stretch?.spacing
  const isByHand = [
    spectrum.periods,
    spectrum.endsAt,
    spectrum.upTo,
    spectrum.window,
  ].some((value) => value != null)

  const field = (
    name: string,
    help: Help,
    unit: string,
    value: number | null | undefined,
    automatic: number | null | undefined,
    onSet: (value: number | null) => void
  ) => (
    <Field name={name} help={help}>
      <NumberField
        label={name}
        value={value ?? null}
        unit={unit}
        placeholder={
          automatic == null ? "Auto" : `Auto · ${quantity(automatic, unit)}`
        }
        isUnsaved={pendingSpectrum !== undefined}
        accepts={(number) =>
          number > 0 && (unit !== "" || Number.isInteger(number))
        }
        onSet={changeSpectrum && onSet}
        onClear={() => onSet(null)}
      />
    </Field>
  )

  return (
    <PanelSection
      id="transient.spectrum"
      title="Spectrum"
      help={spectrumHelp.section}
      badge={isByHand ? "Manual" : undefined}
      summary={
        windowNames[spectrum.window ?? stretch?.window ?? "blackmanHarris"]
      }
    >
      {field(
        "Periods",
        spectrumHelp.periods,
        "",
        spectrum.periods,
        stretch?.periods,
        (periods) => changeSpectrum?.({ periods })
      )}
      {field(
        "Ends at",
        spectrumHelp.endsAt,
        "s",
        spectrum.endsAt,
        stretch?.to,
        (endsAt) => changeSpectrum?.({ endsAt })
      )}
      {field(
        "Up to",
        spectrumHelp.upTo,
        "Hz",
        spectrum.upTo,
        stretch?.upTo,
        (upTo) => changeSpectrum?.({ upTo })
      )}
      <Field name="Window" help={spectrumHelp.window}>
        <SelectMenu
          label="Window"
          value={spectrum.window ?? auto}
          options={[
            { value: auto, name: `Auto · ${windowNames.blackmanHarris}` },
            ...Object.entries(windowNames).map(([value, name]) => ({
              value,
              name,
            })),
          ]}
          onChange={
            changeSpectrum &&
            ((next) =>
              changeSpectrum({
                window: next === auto ? null : (next as WindowName),
              }))
          }
        />
      </Field>
      <Choice pending={pendingSpectrum} draft={draft} />
      {spacing && (
        <p className="pt-1.5 text-xs text-muted-foreground">
          Bins of {quantity(spacing, "Hz")} · tells apart what is{" "}
          {quantity(
            spacing * binsToTellApart[stretch.window ?? "blackmanHarris"],
            "Hz"
          )}{" "}
          apart
        </p>
      )}
    </PanelSection>
  )
}
