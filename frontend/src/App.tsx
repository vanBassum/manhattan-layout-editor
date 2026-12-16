import { Navigate, Route, Routes } from "react-router"

import { ProjectsPage } from "@/projects/ProjectsPage"
import { ProjectPage } from "@/viewer/ProjectPage"

export function App() {
  return (
    <Routes>
      <Route path="/" element={<ProjectsPage />} />
      <Route
        path="/projects/:projectId/schematic"
        element={<ProjectPage side="schematic" />}
      />
      <Route
        path="/projects/:projectId/board"
        element={<ProjectPage side="board" />}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
