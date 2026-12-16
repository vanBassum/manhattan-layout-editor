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
import { divideTabs } from "@/shell/openProjects"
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
const tabs = () =>
  within(screen.getByRole("navigation", { name: "Open projects" }))
    .queryAllByRole("link")
    .map((tab) => tab.textContent)
const projects = async () => within(await screen.findByRole("dialog"))

test("every opened project gets a tab, and the browser goes on where it was", async () => {
  open()
  await user.click(
    await (await projects()).findByRole("link", { name: /Supply/ })
  )
  await user.click(screen.getByRole("button", { name: "Projects" }))
  await user.type(
    (await projects()).getByLabelText("Search projects"),
    "divider"
  )
  expect((await projects()).getAllByRole("link")).toHaveLength(1)
  await user.click((await projects()).getByRole("link", { name: /Divider/ }))
  await user.click(await screen.findByRole("link", { name: "PCB" }))
  expect(tabs()).toEqual(["Supply", "Divider"])

  cleanup()
  open()
  await waitFor(() => expect(address()).toBe("/projects/p1/board"))
  expect(tabs()).toEqual(["Supply", "Divider"])
})

test("closing a tab shows the one beside it, and leaves the project", async () => {
  localStorage.setItem("manhattan.open-projects", '["p1","p2","p3"]')
  open("/projects/p2/board")

  await user.click(
    await screen.findByRole("button", { name: "Close Amplifier" })
  )
  expect(address()).toBe("/projects/p3/board")
  await user.click(screen.getByRole("button", { name: "Close Divider" }))
  expect(address()).toBe("/projects/p3/board")
  await user.click(screen.getByRole("button", { name: "Close Supply" }))

  expect(address()).toBe("/")
  expect((await projects()).getAllByRole("link")).toHaveLength(3)
})

test("a project that is gone has no tab", async () => {
  localStorage.setItem("manhattan.open-projects", '["gone","p2"]')
  open()

  await waitFor(() => expect(address()).toBe("/projects/p2/schematic"))
  expect(tabs()).toEqual(["Amplifier"])
})

test("a new project and a copy open at once", async () => {
  open("/projects/p1/schematic")
  await screen.findByText("R1 10k")

  await user.click(screen.getByRole("button", { name: "Projects" }))
  await user.click(
    (await projects()).getByRole("button", { name: "Duplicate Divider" })
  )
  expect(await screen.findByLabelText("Name")).toHaveValue("Divider copy")
  await user.click(screen.getByRole("button", { name: "Duplicate" }))
  await waitFor(() => expect(address()).toBe("/projects/p4/schematic"))

  await user.click(screen.getByRole("button", { name: "Projects" }))
  await user.click(
    (await projects()).getByRole("button", { name: "New project" })
  )
  await user.type(await screen.findByLabelText("Name"), "Filter{Enter}")
  await waitFor(() => expect(address()).toBe("/projects/p5/schematic"))
  expect(tabs()).toEqual(["Divider", "Divider copy", "Filter"])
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
  localStorage.setItem("manhattan.open-projects", '["p1","p2"]')
  open("/projects/p2/board")
  await user.click(await screen.findByRole("link", { name: "Settings" }))

  expect(screen.getByRole("link", { current: true })).toHaveTextContent(
    "Amplifier"
  )
  await user.click(screen.getByRole("link", { name: "PCB" }))
  expect(address()).toBe("/projects/p2/board")
})

test("a project that is closed from the settings stays closed", async () => {
  localStorage.setItem("manhattan.open-projects", '["p1","p2"]')
  open("/projects/p2/board")
  await user.click(await screen.findByRole("link", { name: "Settings" }))

  await user.click(screen.getByRole("button", { name: "Close Amplifier" }))
  expect(address()).toBe("/settings")
  await user.click(screen.getByRole("button", { name: "Close settings" }))
  expect(address()).toBe("/projects/p1/board")
  expect(tabs()).toEqual(["Divider"])
})

test("tabs that do not fit go together in one, but never the active one", () => {
  const all = ["a", "b", "c", "d"].map((id) => ({ id }))
  const divide = (active: string, room: number) =>
    divideTabs(all, active, room).map((part) =>
      part.map(({ id }) => id).join("")
    )

  expect(divide("a", 4)).toEqual(["abcd", ""])
  expect(divide("a", 3)).toEqual(["ab", "cd"])
  expect(divide("d", 3)).toEqual(["ad", "bc"])
  expect(divide("d", 1)).toEqual(["d", "abc"])
})
