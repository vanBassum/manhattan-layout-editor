import { X } from "lucide-react"

import type { Help } from "@/components/HelpHint"
import { IconButton } from "@/components/IconButton"
import {
  exactQuantity,
  parseNumber,
  parseQuantity,
  quantity,
} from "@/components/quantity"
import { SelectMenu } from "@/components/SelectMenu"
import { ValueField } from "@/components/ValueField"
import { Choice } from "@/drafts/Choice"
import type { ProjectDraft } from "@/drafts/useDraft"
import { Field } from "@/viewer/panel/Field"
import { PanelSection } from "@/viewer/panel/PanelSection"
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
    { write, read }: Writing,
    value: number | null | undefined,
    automatic: number | null | undefined,
    onSet: (value: number | null) => void
  ) => (
    <Field name={name} help={help}>
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <ValueField
            label={name}
            value={value == null ? "" : write(value)}
            placeholder={
              automatic == null ? "Auto" : `Auto · ${write(automatic)}`
            }
            isUnsaved={pendingSpectrum !== undefined}
            accepts={(text) => text === "" || read(text) !== null}
            onSet={
              changeSpectrum &&
              ((text) => onSet(text === "" ? null : read(text)))
            }
          />
        </div>
        {value != null && (
          <IconButton
            label={`${name} by itself`}
            size="icon-xs"
            className="text-muted-foreground"
            disabled={!changeSpectrum}
            onClick={() => onSet(null)}
          >
            <X />
          </IconButton>
        )}
      </div>
    </Field>
  )

  return (
    <PanelSection
      id="transient.spectrum"
      title="Spectrum"
      help={spectrumHelp.section}
      badge={isByHand ? "By hand" : undefined}
    >
      {field(
        "Periods",
        spectrumHelp.periods,
        counted,
        spectrum.periods,
        stretch?.periods,
        (periods) => changeSpectrum?.({ periods })
      )}
      {field(
        "Ends at",
        spectrumHelp.endsAt,
        seconds,
        spectrum.endsAt,
        stretch?.to,
        (endsAt) => changeSpectrum?.({ endsAt })
      )}
      {field(
        "Up to",
        spectrumHelp.upTo,
        hertz,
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

interface Writing {
  write: (value: number) => string
  read: (text: string) => number | null
}

const counted: Writing = {
  write: (value) => `${value}`,
  read: (text) => {
    const number = parseNumber(text)
    return number !== null && Number.isInteger(number) && number > 0
      ? number
      : null
  },
}

const inUnit = (unit: string): Writing => ({
  write: (value) => exactQuantity(Number(value.toPrecision(6)), unit),
  read: (text) => {
    const value = parseQuantity(text, unit)
    return value !== null && value > 0 ? value : null
  },
})

const seconds = inUnit("s")
const hertz = inUnit("Hz")
