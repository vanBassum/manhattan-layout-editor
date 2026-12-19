import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { beforeEach, expect, test } from "vitest"

import { App } from "@/App"
import { AppProviders } from "@/AppProviders"
import { instrumentKinds } from "@/bench/instruments/supplies"
import { FakeBackend } from "@/test/FakeBackend"

let backend: FakeBackend
const user = userEvent.setup()

beforeEach(() => {
  localStorage.clear()
  backend = new FakeBackend()
})

async function openBench() {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={["/projects/p1/bench"]}>
        <App />
      </MemoryRouter>
    </AppProviders>
  )
  await screen.findByRole("region", { name: "Schematic" })
}

async function add(name: string) {
  // Until the terminals are known there is nothing to connect it to.
  const button = await screen.findByRole("button", { name: "Instrument" })
  await waitFor(() => expect(button).toBeEnabled())
  await user.click(button)
  await user.click(await screen.findByRole("menuitem", { name }))
}

test("every instrument of the menu comes on the bench, as often as it is chosen", async () => {
  await openBench()

  for (const { name } of instrumentKinds) {
    await add(name)
  }
  await add("DC Voltage Source")

  for (const title of [
    "V1 · DC Voltage Source",
    "I1 · DC Current Source",
    "V2 · DC Voltage Source",
  ]) {
    expect(await screen.findByRole("region", { name: title })).toBeVisible()
  }
  // Each panel has a place of its own.
  const panels = ["V1", "V2", "I1"].map(
    (name) =>
      screen.getByRole("region", { name: new RegExp(`^${name} `) })
        .parentElement!.style.cssText
  )
  expect(new Set(panels).size).toBe(3)
})

test("while it runs, every change is measured again", async () => {
  await openBench()
  await add("DC Voltage Source")
  const panel = await screen.findByRole("region", {
    name: "V1 · DC Voltage Source",
  })
  const current = within(panel).getByRole("status", { name: "Current of V1" })
  expect(current).toHaveTextContent("—")

  await user.click(screen.getByRole("button", { name: "Run" }))
  // 5 V over 11 kΩ.
  await waitFor(() => expect(current).toHaveTextContent("455 µA"))

  const voltage = within(panel).getByRole("textbox", { name: "Voltage of V1" })
  await user.clear(voltage)
  await user.type(voltage, "11{Enter}")
  await waitFor(() => expect(current).toHaveTextContent("1 mA"))
  // Measured as it is, before it is saved.
  expect(backend.measurements.at(-1)?.changes.at(-1)?.edit).toMatchObject({
    type: "set_supply",
    value: 11,
  })

  await user.click(screen.getByRole("button", { name: "Stop" }))
  expect(current).toHaveTextContent("—")
})

test("a current source can be connected to any two terminals", async () => {
  await openBench()
  await add("DC Current Source")
  const panel = await screen.findByRole("region", {
    name: "I1 · DC Current Source",
  })
  const end = (name: string) =>
    within(panel).getByRole("combobox", { name: new RegExp(`^${name} of I1`) })
  expect(end("From")).toHaveTextContent("GND")
  expect(end("To")).toHaveTextContent("IN")

  await user.click(end("From"))
  // The other end cannot be on the same terminal.
  expect(await screen.findByRole("option", { name: /^IN/ })).toHaveAttribute(
    "aria-disabled",
    "true"
  )
  await user.click(screen.getByRole("option", { name: "OUT" }))

  await waitFor(() => expect(end("From")).toHaveTextContent("OUT"))
  await user.click(screen.getByRole("button", { name: "Run" }))
  // 1 mA through 11 kΩ.
  await waitFor(() =>
    expect(
      within(panel).getByRole("status", { name: "Voltage of I1" })
    ).toHaveTextContent("11 V")
  )
})

test("an instrument can be taken off the bench again", async () => {
  await openBench()
  await add("DC Voltage Source")
  await screen.findByRole("region", { name: "V1 · DC Voltage Source" })

  await user.click(
    screen.getByRole("button", {
      name: "Remove V1 · DC Voltage Source from the bench",
    })
  )

  await waitFor(() =>
    expect(
      screen.queryByRole("region", { name: "V1 · DC Voltage Source" })
    ).toBeNull()
  )
})
