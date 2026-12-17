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
    <section aria-label="Spectrum view" className="border-t py-2">
      <h3 className="pb-1.5 font-semibold">Scale</h3>
      <SelectMenu
        label="Scale of the spectrum"
        value={look.level}
        options={Object.entries(levelNames).map(([value, name]) => ({
          value,
          name,
        }))}
        onChange={(level) => onChange({ level: level as Level })}
      />
      <div className="pt-1.5">
        {checks.map(([key, name]) => (
          <label
            key={key}
            className="flex min-h-7 cursor-pointer items-center gap-2"
          >
            <input
              type="checkbox"
              checked={look[key]}
              onChange={() => onChange({ [key]: !look[key] })}
              className="size-4 accent-primary"
            />
            {name}
          </label>
        ))}
      </div>
    </section>
  )
}
