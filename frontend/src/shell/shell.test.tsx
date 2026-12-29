import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, useLocation } from "react-router"
import { beforeEach, expect, test } from "vitest"

import { App } from "@/App"
import { AppProviders } from "@/AppProviders"
import { FakeBackend } from "@/test/FakeBackend"

let backend: FakeBackend
const user = userEvent.setup()

beforeEach(() => {
  backend = new FakeBackend()
  backend.projects.push(
    { id: "p2", name: "Amplifier" },
    { id: "p3", name: "Supply" }
  )
})

function Address() {
  return <output aria-label="Address">{useLocation().pathname}</output>
}
const open = (at = "/") =>
  render(
    <AppProviders>
      <MemoryRouter initialEntries={[at]}>
        <App />
        <Address />
      </MemoryRouter>
    </AppProviders>
  )

const address = () => screen.getByLabelText("Address").textContent
/** The name of the project in the top bar, which opens all projects. */
const projectButton = (name: string) =>
  screen.findByRole("button", { name: `Project ${name}` })
const projects = async () => within(await screen.findByRole("dialog"))

test("the project's name is in the top bar, and the browser goes on where it was", async () => {
  open()
  await user.click(
    await (await projects()).findByRole("link", { name: /Supply/ })
  )
  await user.click(await projectButton("Supply"))
  await user.type(
    (await projects()).getByLabelText("Search projects"),
    "divider"
  )
  expect((await projects()).getAllByRole("link")).toHaveLength(1)
  await user.click((await projects()).getByRole("link", { name: /Divider/ }))
  await user.click(await screen.findByRole("link", { name: "PCB" }))
  await projectButton("Divider")

  cleanup()
  open()
  await waitFor(() => expect(address()).toBe("/projects/p1/board"))
})

test("a project that is gone is not gone on with", async () => {
  localStorage.setItem(
    "manhattan.last-visit",
    '{"projectId":"gone","view":"board"}'
  )
  open()

  expect((await projects()).getAllByRole("link")).toHaveLength(3)
  expect(address()).toBe("/")
})

test("a view that is no longer there is gone on with as the schematic", async () => {
  localStorage.setItem(
    "manhattan.last-visit",
    '{"projectId":"p1","view":"simulation"}'
  )
  open()

  await screen.findByText("R1 10k")
  expect(address()).toBe("/projects/p1/schematic")
})

test("the tab of the bench leads to the circuit on the bench", async () => {
  open("/projects/p1/schematic")
  const benches = await screen.findByRole("navigation", { name: "Benches" })

  await user.click(within(benches).getByRole("link", { name: "Bench" }))
  expect(address()).toBe("/projects/p1/bench")
  // Only the drawing: the toolbar is in the editor.
  const panel = await screen.findByRole("region", { name: "Schematic" })
  expect(within(panel).queryByRole("button", { name: "Fit" })).toBeNull()

  // The bench zooms by itself, around its middle; the percentage goes back to 100%.
  await user.click(screen.getByRole("button", { name: "Zoom in" }))
  expect(
    screen.getByRole("button", { name: "Zoom to 100%" })
  ).toHaveTextContent("125%")
  await user.click(screen.getByRole("button", { name: "Zoom to 100%" }))
  expect(
    screen.getByRole("button", { name: "Zoom to 100%" })
  ).toHaveTextContent("100%")
  expect(
    within(benches).getByRole("link", { current: "page" })
  ).toHaveTextContent("Bench")
})

test("a new project and a copy open at once", async () => {
  open("/projects/p1/schematic")
  await screen.findByText("R1 10k")

  await user.click(await projectButton("Divider"))
  await user.click(
    (await projects()).getByRole("button", { name: "Duplicate Divider" })
  )
  expect(await screen.findByLabelText("Name")).toHaveValue("Divider copy")
  await user.click(screen.getByRole("button", { name: "Duplicate" }))
  await waitFor(() => expect(address()).toBe("/projects/p4/schematic"))

  await user.click(await projectButton("Divider copy"))
  await user.click(
    (await projects()).getByRole("button", { name: "New project" })
  )
  await user.type(await screen.findByLabelText("Name"), "Filter{Enter}")
  await waitFor(() => expect(address()).toBe("/projects/p5/schematic"))
  await projectButton("Filter")
})

test("the colours can be chosen, and follow the computer until then", async () => {
  open("/projects/p1/schematic")
  const { dataset } = document.documentElement
  expect(dataset.theme).toBe("system")

  await user.click(await screen.findByRole("link", { name: "Settings" }))
  await user.click(screen.getByRole("button", { name: "Dark" }))
  expect(dataset.theme).toBe("dark")
  await user.click(screen.getByRole("button", { name: "Dark" }))
  expect(dataset.theme).toBe("dark")

  cleanup()
  open()
  expect(dataset.theme).toBe("dark")
})

test("closing the settings goes back to where somebody was", async () => {
  open("/projects/p2/board")
  await user.click(await screen.findByRole("link", { name: "Settings" }))
  expect(address()).toBe("/settings")

  await user.click(screen.getByRole("button", { name: "Close settings" }))
  expect(address()).toBe("/projects/p2/board")
})

test("the project stays open behind the settings", async () => {
  open("/projects/p2/board")
  await user.click(await screen.findByRole("link", { name: "Settings" }))

  await projectButton("Amplifier")
  await user.click(screen.getByRole("link", { name: "PCB" }))
  expect(address()).toBe("/projects/p2/board")
})
