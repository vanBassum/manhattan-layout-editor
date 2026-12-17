import { cn } from "cn"

import type { Design, Side } from "@/viewer/design"
import { PanelSection } from "@/viewer/panel/PanelSection"

interface Props {
  side: Side
  design: Design
}

/** What is wrong with this side of the design, and whether the two sides agree. */
export function CheckSection({ side, design }: Props) {
  const { status, partsWithoutFootprint } = design
  const problems =
    side === "schematic" ? status.schematicProblems : status.boardProblems
  const { pinsToUpdate } = status
  return (
    <PanelSection
      id={`check.${side}`}
      title={side === "schematic" ? "Electrical check" : "Design rule check"}
      badge={<Verdict count={problems.length} />}
    >
      {problems.length > 0 && (
        <ul className="list-disc space-y-1 pb-2 pl-4 marker:text-destructive">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
      {side === "schematic" && partsWithoutFootprint.length > 0 && (
        <p className="text-destructive">
          No footprint chosen yet: {partsWithoutFootprint.join(", ")}
        </p>
      )}
      {pinsToUpdate.length > 0 && (
        <p className="text-destructive">
          Connected differently on the PCB: {pinsToUpdate.join(", ")}
        </p>
      )}
      {partsWithoutFootprint.length === 0 && pinsToUpdate.length === 0 && (
        <p className="text-good">PCB matches the schematic</p>
      )}
    </PanelSection>
  )
}

function Verdict({ count }: { count: number }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[11px] font-medium",
        count === 0
          ? "bg-good-soft text-good"
          : "bg-destructive-soft text-destructive"
      )}
    >
      {count === 0 ? "No errors" : count === 1 ? "1 error" : `${count} errors`}
    </span>
  )
}
