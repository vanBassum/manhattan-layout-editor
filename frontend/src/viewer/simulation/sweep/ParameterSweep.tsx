import { useState } from "react"

import type { SectionHelp } from "@/components/ContextHelp"
import { Switch } from "@/components/ui/switch"
import { PanelSection } from "@/components/PanelSection"
import { AxisFields } from "@/viewer/simulation/sweep/AxisFields"
import type { SweepAxis, SweepOption } from "@/viewer/simulation/sweep/sweep"

interface Props {
  id: string
  help: SectionHelp
  axis: SweepAxis | null
  /** Switched off it keeps what it changes. */
  isEnabled: boolean
  options: SweepOption[]
  isUnsaved: boolean
  /** What it comes to, when it can be done. */
  values: number[] | undefined
  onChange:
    ((update: { traces?: SweepAxis | null; hasTraces: boolean }) => void) | null
}

/** Whether an analysis that has a graph by itself is repeated, and while what changes. Every value gives a trace. */
export function ParameterSweep({
  id,
  help,
  axis,
  isEnabled,
  options,
  isUnsaved,
  values,
  onChange,
}: Props) {
  // Without a parameter there is nothing to switch on yet: first somebody chooses one.
  const [isChoosing, setIsChoosing] = useState(false)
  const isOn = axis ? isEnabled : isChoosing
  return (
    <PanelSection
      id={id}
      title="Sweep"
      help={help}
      summary={isOn && values ? `${values.length} traces` : undefined}
      action={
        <Switch
          aria-label="Sweep"
          className="mr-1.5"
          checked={isOn}
          disabled={!onChange}
          onCheckedChange={(next) => {
            setIsChoosing(next)
            if (axis) {
              onChange?.({ hasTraces: next })
            }
          }}
        />
      }
    >
      {isOn && (
        <>
          <AxisFields
            label="Sweep"
            use="traces"
            axis={axis}
            options={options}
            isUnsaved={isUnsaved}
            stepBefore={null}
            onChange={
              onChange &&
              ((traces) => {
                setIsChoosing(false)
                onChange({ traces, hasTraces: true })
              })
            }
          />
        </>
      )}
    </PanelSection>
  )
}
