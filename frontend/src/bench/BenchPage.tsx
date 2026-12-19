import { SchematicIcon } from "@/shell/SchematicIcon"
import { Board } from "@/bench/Board"
import type { Placement } from "@/bench/layout"
import { useBenchLayout } from "@/bench/useBenchLayout"
import { DrawingArea } from "@/viewer/DrawingArea"
import { ErrorBar } from "@/viewer/ErrorBar"
import { VersionMessages } from "@/viewer/ProjectLayout"
import { findSelected } from "@/viewer/selection"
import { useDesign } from "@/viewer/useDesign"
import { useProject } from "@/viewer/useProject"

/** Where the panels stand on a bench that was never changed: the circuit on the left, room for instruments beside it. */
const start: Placement[] = [{ id: "schematic", x: 0, y: 0, w: 14, h: 10 }]

/** The project on its bench: the circuit, on a grid where instruments can stand beside it. */
export function BenchPage() {
  const project = useProject()
  const { id, version, changes, select } = project
  const { data: design, error } = useDesign(id, "schematic", version, changes)
  const bench = useBenchLayout(id, start)

  return (
    <div className="h-full">
      <Board
        items={[
          {
            placement: bench.layout[0],
            title: "Schematic",
            icon: <SchematicIcon />,
            content: (
              <DrawingArea
                projectId={id}
                name="simulation"
                design={design}
                selected={
                  design ? findSelected(design, project.selection) : null
                }
                onSelect={select}
                undo={project.undo}
                redo={project.redo}
                hasToolbar={false}
              >
                <VersionMessages project={project} />
                {error && <ErrorBar message={error.message} />}
              </DrawingArea>
            ),
          },
        ]}
        maximizedId={bench.maximizedId}
        onPlace={bench.move}
        onToggleMaximized={bench.toggleMaximized}
        view={bench.view}
        onView={bench.changeView}
      />
    </div>
  )
}
