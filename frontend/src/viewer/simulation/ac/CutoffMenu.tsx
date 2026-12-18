import { SelectMenu } from "@/components/SelectMenu"
import { MenuNote, MenuSection } from "@/components/ViewMenu"
import { exactQuantity, parseQuantity } from "@/components/quantity"
import { ValueField } from "@/components/ValueField"
import type { CutoffChoice } from "@/viewer/simulation/ac/cutoff"
import { cutoffHelp } from "@/viewer/simulation/help"

const choices: Record<CutoffChoice["from"], string> = {
  off: "Off",
  frequency: "From the gain at a frequency",
  highest: "From the highest gain",
}

interface Props {
  choice: CutoffChoice
  /** Whether there is a gain to show them on. */
  hasGain: boolean
  onChange: (update: Partial<CutoffChoice>) => void
}

/** Whether the −3 dB points show, and what they are measured from. */
export function CutoffMenu({ choice, hasGain, onChange }: Props) {
  return (
    <MenuSection title="−3 dB points" help={cutoffHelp}>
      <SelectMenu
        label="−3 dB points"
        value={choice.from}
        options={Object.entries(choices).map(([value, name]) => ({
          value: value as CutoffChoice["from"],
          name,
        }))}
        onChange={(from) => onChange({ from })}
      />
      {choice.from === "frequency" && (
        <ValueField
          label="Frequency of the reference"
          value={exactQuantity(choice.hertz, "Hz")}
          isUnsaved={false}
          accepts={(text) => (parseQuantity(text, "Hz") ?? 0) > 0}
          onSet={(text) => onChange({ hertz: parseQuantity(text, "Hz")! })}
        />
      )}
      {choice.from !== "off" && !hasGain && (
        <MenuNote>
          They show on a curve of the gain. There is none in sight.
        </MenuNote>
      )}
    </MenuSection>
  )
}
