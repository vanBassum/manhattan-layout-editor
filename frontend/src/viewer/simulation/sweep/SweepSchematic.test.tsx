import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { expect, test } from "vitest"

import { backend, button, fill, openPage, user } from "@/test/simulationPage"
import { open, sweepSwitch, chart, outdated, run } from "@/test/sweepPage"

const drawing = () => screen.findByRole("group", { name: "Simulation" })

test("the sweep is switched on for a graph and off for the schematic, and keeps how it was set", async () => {
  await openPage()
  expect(await drawing()).toBeInTheDocument()
  expect(button("Graph")).toBeDisabled()
  expect(screen.queryByRole("button", { name: "Run" })).toBeNull()
  expect(screen.queryByLabelText("X-axis from")).toBeNull()

  await user.click(sweepSwitch())
  await fill("X-axis to", "5")
  expect(screen.getByText("Run the sweep to see its curves.")).toBeVisible()
  expect(button("Graph")).toHaveAttribute("aria-pressed", "true")

  await user.click(sweepSwitch())
  expect(await drawing()).toBeInTheDocument()
  expect(screen.queryByText("Set by the sweep")).toBeNull()

  await user.click(sweepSwitch())
  expect(screen.getByRole("textbox", { name: "X-axis to" })).toHaveValue("5")
  expect(button("Graph")).toHaveAttribute("aria-pressed", "true")
})

/** On the curve of OUT, halfway: 5 V on IN gives 454.5 mV. From 0 to 954.5 mV is 536 pixels, up from 550. */
async function pickHalfway() {
  const height = 550 - (0.4545 / 0.95455) * 536
  const at = { clientX: 68 + 356, clientY: height }
  fireEvent.pointerMove(chart(), at)
  fireEvent.pointerDown(chart(), { ...at, button: 0 })
  fireEvent.pointerUp(chart(), at)
  return screen.findByRole("button", { name: "Show in schematic" })
}

test("a point of the graph shows in the schematic, and changes nothing on the bench", async () => {
  await open()
  await run()
  backend.measurements.length = 0

  await user.click(await pickHalfway())

  expect(await within(await drawing()).findByText(/^0\.4545/)).toBeVisible()
  expect(screen.getByText("IN 5 V")).toBeVisible()
  const { at } = backend.measurements[0]
  expect(at).toEqual({ x: 5, trace: null, inputs: expect.any(String) })
  expect(screen.getByLabelText("Voltage of IN")).toHaveValue("11")
  expect(backend.changes).toEqual([])

  // It is still there in the graph.
  await user.click(button("Graph"))
  expect(chart().querySelector("[data-picked]")).not.toBeNull()
  await user.click(button("Schematic"))
  await user.click(button("Back to what is set on the bench"))
  expect(await within(await drawing()).findByText("1 V")).toBeVisible()
})

test("a point of an old result is let go", async () => {
  await open()
  await run()
  await pickHalfway()

  act(() => backend.setR1("4k"))

  await screen.findByRole("button", outdated)
  await user.click(button("Schematic"))
  expect(await screen.findByText(/With what is set on the bench/)).toBeVisible()
})

test("a probe has a small graph of the sweep, with the point that is looked at, and only when there is a sweep", async () => {
  await open()
  await run()
  await user.click(await pickHalfway())

  await user.click(await within(await drawing()).findByText("R1 10k"))
  const probe = () => screen.getByRole("region", { name: "Probe on R1" })
  const graph = within(probe()).getByRole("img", {
    name: "|I(R1)| against IN",
  })
  expect(graph.querySelector("circle")).not.toBeNull()
  expect(probe()).toHaveTextContent("0 A – 909 µA")

  await user.click(sweepSwitch())
  expect(await within(probe()).findByText("1 mA")).toBeVisible()
  expect(within(probe()).queryByRole("img")).toBeNull()
})

test("a project with a sweep opens with its graph, without measuring for the schematic", async () => {
  await open()
  await user.click(button("Save"))
  await waitFor(() => expect(button("Save")).toBeDisabled())
  cleanup()
  backend.measurements.length = 0

  await openPage()
  await screen.findByText("Run the sweep to see its curves.")

  expect(backend.measurements).toEqual([])
})
