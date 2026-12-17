import { MiniChart, type MiniCurves } from "@/chart/MiniChart"
import { preciseQuantity } from "@/components/quantity"
import type { ProjectDraft } from "@/drafts/useDraft"
import type { DesignPart, WireStretch } from "@/viewer/design"
import { Field } from "@/viewer/panel/Field"
import { PartValue } from "@/viewer/panel/PartValue"
import type { AnalysisPoint, Checks } from "@/viewer/simulation/analysisView"
import { LimitNotes } from "@/viewer/simulation/limits/LimitNotes"
import type { LimitsView } from "@/viewer/simulation/limits/limits"
import { PartLimitsField } from "@/viewer/simulation/limits/PartLimitsField"
import { ReadingList } from "@/viewer/simulation/ReadingList"
import { thingsOf, withPhase, type Thing } from "@/viewer/simulation/readings"

interface Props {
  part: DesignPart | undefined
  wire: WireStretch | undefined
  /** Whether it stays: then there is more in it, and values can be changed. */
  isOpen: boolean
  version: number | undefined
  draft: ProjectDraft | null
  things: Thing[]
  isFresh: boolean
  limits: LimitsView | undefined
  /** Null when what shows says nothing about the limits. */
  checks: { of: (part: string) => Checks; about: string | null } | null
  belowReading: AnalysisPoint["belowReading"]
  curves: MiniCurves[]
  onOpenGraph: () => void
}

/** What was measured of a part or a wire in the schematic. */
export function ProbeCard({
  part,
  wire,
  isOpen,
  version,
  draft,
  things,
  isFresh,
  limits,
  checks,
  belowReading,
  curves,
  onOpenGraph,
}: Props) {
  const limited =
    part && limits?.parts.find((p) => p.reference === part.reference)
  return (
    <>
      {part && isOpen && part.value !== "" && version !== undefined && (
        <Field name="Value">
          <PartValue part={part} version={version} draft={draft} />
        </Field>
      )}
      {part && (
        <ReadingList
          things={thingsOf(things, { part: part.reference, net: null })}
          isFresh={isFresh}
          more={isOpen ? belowReading : undefined}
        />
      )}
      {limits && limited && checks && (
        <LimitNotes
          part={limited}
          limits={limits}
          checks={checks.of(limited.reference)}
          isOpen={isOpen}
          about={checks.about}
        />
      )}
      {limits && limited && isOpen && (
        <PartLimitsField part={limited} limits={limits} draft={draft} />
      )}
      {wire && (
        <>
          <Field name="Voltage" isRight>
            {wire.volts === null
              ? "–"
              : withPhase(wire.volts, "V", wire.voltsPhase, preciseQuantity)}
          </Field>
          <Field name="Current" isRight>
            {wire.amps === null
              ? "Depends on how it is wired"
              : withPhase(wire.amps, "A", wire.ampsPhase, preciseQuantity)}
            {wire.ampsPhase != null && ` into ${wire.currentInto}`}
          </Field>
        </>
      )}
      {curves.map((mini) =>
        isOpen ? (
          <button
            key={mini.name}
            type="button"
            title="Open the graph"
            className="block w-full rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            onClick={onOpenGraph}
          >
            <MiniChart {...mini} />
          </button>
        ) : (
          <MiniChart key={mini.name} {...mini} />
        )
      )}
    </>
  )
}
