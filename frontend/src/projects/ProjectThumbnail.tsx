import { useQuery } from "@tanstack/react-query"

import { useApi } from "@/api/ApiContext"
import { unwrap, type Schemas } from "@/api/client"
import { DrawingLayer } from "@/viewer/canvas/DrawingLayer"
import { defaultLayers } from "@/viewer/layers"

/** The schematic of a project as it is now, as small as what it is in. */
export function ProjectThumbnail({
  project: { id, version },
}: {
  project: Schemas["ProjectSummary"]
}) {
  const api = useApi()
  const { data } = useQuery({
    queryKey: ["thumbnail", id, version],
    queryFn: ({ signal }) =>
      unwrap(
        api.POST("/api/projects/{id}/draft/schematic", {
          params: { path: { id } },
          body: { version, changes: [] },
          signal,
        })
      ),
    // A version never changes.
    staleTime: Infinity,
  })
  const drawing = data?.drawing
  return (
    drawing && (
      <svg
        viewBox={drawing.bounds.join(" ")}
        className="pointer-events-none size-full font-medium"
        aria-hidden
      >
        <DrawingLayer
          items={drawing.items}
          layers={defaultLayers.schematic}
          part={null}
          net={null}
        />
      </svg>
    )
  )
}
