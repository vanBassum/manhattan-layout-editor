import { cn } from "cn"

import { SelectMenu } from "@/components/SelectMenu"
import { Button } from "@/components/ui/button"
import { readingOptions } from "@/viewer/simulation/channels/ChannelCard"
import {
  titleOf,
  type SweepChannel,
  type SweepSetup,
} from "@/viewer/simulation/sweep/sweep"

interface Props {
  /** The reading along x. Null: the parameter of the sweep. */
  along: SweepChannel | null
  /** Such as "RV1". */
  parameter: string
  readings: SweepSetup["readings"]
  isOpen: boolean
  onOpen: () => void
  /** Null when nothing can be changed. */
  onChange: ((along: SweepChannel | null) => void) | null
}

/** Not a name of a reading: those have no space in front. */
const ofParameter = " parameter"

/**
 * What the horizontal axis shows: the parameter of the sweep, or a reading that is measured at every point, such as
 * Ic(Q1). Choosing it measures nothing again: every reading is in the result.
 */
export function XAxisCard({
  along,
  parameter,
  readings,
  isOpen,
  onOpen,
  onChange,
}: Props) {
  const name = along ? titleOf(along) : parameter
  if (!isOpen) {
    return (
      <button
        type="button"
        aria-label={`X-axis ${name}`}
        className="flex h-7 max-w-48 items-center gap-1.5 rounded-md border px-2 text-xs outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
        onClick={onOpen}
      >
        <span className="font-semibold">X</span>
        <span className="truncate">{name}</span>
      </button>
    )
  }
  const problem =
    along && !readings.some(({ name }) => name === along.reading)
      ? `${along.reading} is not in the circuit.`
      : null
  return (
    <div
      role="group"
      aria-label="X-axis"
      className="w-56 max-w-full space-y-1 rounded-md border border-t-2 border-t-foreground/40 px-1.5 py-1 text-xs"
    >
      <div className="flex min-h-7 items-center gap-0.5">
        <span className="flex-1 pl-1 font-semibold">X-axis</span>
        <Button
          variant="outline"
          size="sm"
          aria-label="Absolute value along x"
          aria-pressed={along?.isAbsolute ?? false}
          title="Without its sign"
          disabled={!onChange || !along}
          className={cn(
            "px-2",
            along?.isAbsolute && "border-primary text-primary"
          )}
          onClick={() =>
            along && onChange?.({ ...along, isAbsolute: !along.isAbsolute })
          }
        >
          |x|
        </Button>
      </div>
      <SelectMenu
        label="Reading along x"
        value={along?.reading ?? ofParameter}
        fallback={along?.reading}
        options={[
          {
            value: ofParameter,
            name: `${parameter}, the parameter`,
            group: "Sweep",
          },
          ...readingOptions(readings),
        ]}
        onChange={
          onChange &&
          ((next) =>
            onChange(
              next === ofParameter
                ? null
                : { reading: next, isAbsolute: along?.isAbsolute ?? false }
            ))
        }
      />
      {problem && <p className="px-1 text-destructive">{problem}</p>}
    </div>
  )
}
