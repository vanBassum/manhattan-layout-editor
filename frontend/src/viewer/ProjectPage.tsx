import type { Side } from "@/viewer/design"
import { BoardSection } from "@/viewer/panel/BoardSection"
import { CheckSection } from "@/viewer/panel/CheckSection"
import { HistorySection } from "@/viewer/panel/HistorySection"
import { NetsSection } from "@/viewer/panel/NetsSection"
import { PartsPanel } from "@/viewer/panel/PartsPanel"
import { SelectionSection } from "@/viewer/panel/SelectionSection"
import { SidePanel } from "@/viewer/panel/SidePanel"
import { ProjectFrame } from "@/viewer/ProjectFrame"
import { findSelected } from "@/viewer/selection"
import { useDesign } from "@/viewer/useDesign"
import { useProject } from "@/viewer/useProject"

/** One project: its drawing with everything around it. The address says which side and which version. */
export function ProjectPage({ side }: { side: Side }) {
  const project = useProject()
  const { history, version, isCurrent, change, select } = project
  const { data: design, error } = useDesign(project.id, side, version)
  const selected = design ? findSelected(design, project.selection) : null

  function setValue(reference: string, value: string) {
    // Based on the version that is on the screen: that is the one the user looked at.
    void project.save(design!.status.version, [
      { type: "set_value", reference, value },
    ])
  }

  return (
    <ProjectFrame
      project={project}
      name={side}
      design={design}
      designError={error}
      selected={selected}
      left={
        <PartsPanel design={design} selected={selected} onSelect={select} />
      }
      right={
        <SidePanel
          side="right"
          title={side === "schematic" ? "Schematic" : "PCB"}
          initialWidth={320}
        >
          {design && (
            <>
              <SelectionSection
                title={
                  side === "board" && selected?.part ? "Placement" : "Selection"
                }
                design={design}
                selected={selected}
                onSelect={select}
                onSetValue={isCurrent && !change.isPending ? setValue : null}
              />
              <NetsSection
                nets={design.nets}
                selected={selected}
                onSelect={select}
              />
              {design.board && <BoardSection {...design.board} />}
              <CheckSection side={side} status={design.status} />
            </>
          )}
          {history && (
            <HistorySection
              history={history}
              shown={version}
              onShow={project.show}
            />
          )}
        </SidePanel>
      }
    />
  )
}
