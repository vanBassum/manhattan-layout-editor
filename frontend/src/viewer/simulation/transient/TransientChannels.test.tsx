import { screen, waitFor } from "@testing-library/react"
import { expect, test } from "vitest"

import { backend, button, choose, fill, user } from "@/test/simulationPage"
import { openWithSignal, run } from "@/test/transientPage"

const asked = () =>
  backend.measurements.filter(({ changes }) =>
    changes.some(({ edit }) => edit.type === "set_transient")
  ).length

test("another channel is measured by itself", async () => {
  await openWithSignal()
  await run()
  const before = asked()
  await user.click(button("Add a channel"))

  await waitFor(() => expect(asked()).toBeGreaterThan(before))
  await waitFor(() => expect(button("Run")).toBeEnabled())
})

async function addCurrent() {
  await user.click(button("Add a channel"))
  await choose(/^Reading of CH3/, "I(R1)")
}

test("a channel that comes back after another run is measured again", async () => {
  await openWithSignal()
  await run()
  await addCurrent()
  await waitFor(() => expect(button("Run")).toBeEnabled())
  await screen.findByRole("button", { name: "Measurement: Valid" })
  await user.click(button("Remove CH3"))
  await fill("Amplitude of IN", "2")
  await screen.findByText(/The circuit or the settings changed/)
  await run()
  await screen.findByRole("button", { name: "Measurement: Valid" })
  const before = asked()

  await addCurrent()
  await waitFor(() => expect(asked()).toBeGreaterThan(before))
  expect(
    await screen.findByRole("button", { name: "Measurement: Valid" })
  ).toBeVisible()
})

test("a result is not called valid as long as a channel is not in it, and that is asked for once", async () => {
  await openWithSignal()
  await run()
  const before = asked()
  backend.analysisProblem = "The simulator is busy."
  await addCurrent()

  expect(
    await screen.findByRole("button", { name: "Measurement: Incomplete" })
  ).toBeVisible()
  expect(await screen.findByText("The simulator is busy.")).toBeVisible()
  expect(asked()).toBe(before + 1)
})
