import { MenuCheck, MenuSection } from "@/components/ViewMenu"
import { SelectMenu } from "@/components/SelectMenu"
import {
  levelNames,
  type Level,
  type SpectrumLook,
} from "@/viewer/simulation/transient/spectrum/spectrum"

const checks = [
  ["hasHarmonics", "Harmonics"],
  ["hasPeaks", "Other peaks"],
  ["hasDirect", "DC, at 0 Hz"],
] as const

/** How a spectrum is shown. None of it changes a number. */
export function SpectrumMenu({
  look,
  onChange,
}: {
  look: SpectrumLook
  onChange: (update: Partial<SpectrumLook>) => void
}) {
  return (
    <MenuSection title="Spectrum">
      <SelectMenu
        label="Scale of the spectrum"
        value={look.level}
        options={Object.entries(levelNames).map(([value, name]) => ({
          value,
          name,
        }))}
        onChange={(level) => onChange({ level: level as Level })}
      />
      {checks.map(([key, name]) => (
        <MenuCheck
          key={key}
          text={name}
          isOn={look[key]}
          onToggle={() => onChange({ [key]: !look[key] })}
        />
      ))}
    </MenuSection>
  )
}
