import { Navigate, Route, Routes } from "react-router"

import { ConnectPage } from "@/access/ConnectPage"
import { LoginPage } from "@/access/LoginPage"
import { SignedIn } from "@/access/SignedIn"
import { SettingsPage } from "@/settings/SettingsPage"
import { useApplyTheme } from "@/settings/useTheme"
import { AppShell } from "@/shell/AppShell"
import { StartPage } from "@/shell/StartPage"
import { ProjectPage } from "@/viewer/ProjectPage"
import { SimulationPage } from "@/viewer/simulation/SimulationPage"

export function App() {
  useApplyTheme()
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<SignedIn />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<StartPage />} />
          <Route
            path="/projects/:projectId/schematic"
            element={<ProjectPage side="schematic" />}
          />
          <Route
            path="/projects/:projectId/board"
            element={<ProjectPage side="board" />}
          />
          <Route
            path="/projects/:projectId/simulation"
            element={<SimulationPage />}
          />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="/connect" element={<ConnectPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
