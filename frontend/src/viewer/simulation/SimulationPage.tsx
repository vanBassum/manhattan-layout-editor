import { useStored } from "@/settings/useStored"
import { analyses, type Analysis } from "@/viewer/simulation/analysis"
import { OperatingPointPage } from "@/viewer/simulation/OperatingPointPage"
import { SelectMenu } from "@/viewer/simulation/SelectMenu"
import { SweepPage } from "@/viewer/simulation/sweep/SweepPage"
import { useProject } from "@/viewer/useProject"

/** A project on its bench, with the instrument that was used last. */
export function SimulationPage() {
  const project = useProject()
  const [analysis, changeAnalysis] = useStored<Analysis>(
    `analysis.${project.id}`,
    "operating-point"
  )
  const Page = analysis === "sweep" ? SweepPage : OperatingPointPage
  return (
    <Page
      key={project.id}
      project={project}
      analysisMenu={
        <div className="border-b p-2">
          <SelectMenu
            label="Analysis"
            value={analysis}
            options={Object.entries(analyses).map(([value, name]) => ({
              value: value as Analysis,
              name,
            }))}
            onChange={(next) => changeAnalysis(() => next)}
          />
        </div>
      }
    />
  )
}
