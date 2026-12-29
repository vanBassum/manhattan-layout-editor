import {
  BatteryMedium,
  ChartScatter,
  Gauge,
  type LucideIcon,
  TrendingUp,
} from "lucide-react"

import { instruments, type Instrument } from "@/bench/instruments/supplies"
import { Toolbar, ToolbarButton } from "@/components/Toolbar"

/** What a dragged instrument carries, so the bench knows it when it is dropped. */
export const instrumentType = "application/x-manhattan-instrument"

export const iconOf: Record<Instrument, LucideIcon> = {
  "DC Source": BatteryMedium,
  Multimeter: Gauge,
  Plotter: ChartScatter,
  Sweeper: TrendingUp,
}

interface Props {
  /** Why nothing can be put on the bench now; null when it can. */
  why: string | null
  /** Click: at the first free place. Dropping it on the bench puts it there. */
  onAdd: (instrument: Instrument) => void
}

/** The bar above the bench with every instrument in a row: click one, or drag it to where it should stand. */
export function InstrumentBar({ why, onAdd }: Props) {
  return (
    <Toolbar label="Instruments">
      {instruments.map((instrument) => {
        const Icon = iconOf[instrument]
        return (
          <ToolbarButton
            key={instrument}
            name={instrument}
            disabled={why !== null}
            title={why ?? `Click or drag ${instrument} to the bench`}
            draggable={why === null}
            onDragStart={(event) => {
              event.dataTransfer.setData(instrumentType, instrument)
              event.dataTransfer.effectAllowed = "copy"
            }}
            onClick={() => onAdd(instrument)}
          >
            <Icon />
          </ToolbarButton>
        )
      })}
    </Toolbar>
  )
}
