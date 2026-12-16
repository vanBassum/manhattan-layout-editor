import { Navigate, Route, Routes } from "react-router"

import { AssistantsPage } from "@/access/AssistantsPage"
import { ConnectPage } from "@/access/ConnectPage"
import { LoginPage } from "@/access/LoginPage"
import { SignedIn } from "@/access/SignedIn"
import { ProjectsPage } from "@/projects/ProjectsPage"
import { useApplyTheme } from "@/settings/useTheme"
import { AppShell } from "@/shell/AppShell"
import { ProjectPage } from "@/viewer/ProjectPage"

export function App() {
  useApplyTheme()
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<SignedIn />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<ProjectsPage />} />
          <Route
            path="/projects/:projectId/schematic"
            element={<ProjectPage side="schematic" />}
          />
          <Route
            path="/projects/:projectId/board"
            element={<ProjectPage side="board" />}
          />
          <Route path="/assistants" element={<AssistantsPage />} />
        </Route>
        <Route path="/connect" element={<ConnectPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
