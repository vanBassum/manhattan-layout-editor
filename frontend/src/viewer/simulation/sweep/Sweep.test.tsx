import { act, screen, waitFor, within } from "@testing-library/react"
import { expect, test } from "vitest"

import {
  backend,
  button,
  choose,
  detail,
  fill,
  user,
} from "@/test/simulationPage"
import { open, chart, isValid, outdated, run, pointAt } from "@/test/sweepPage"

test("a sweep is measured when somebody asks for it, and read at its points", async () => {
  await open()
  backend.measurements.length = 0
  expect(screen.getByText("Run the sweep to see its curves.")).toBeVisible()

  await run()
  // Between 4 and 5 V, a bit closer to 5.
  pointAt(0.47)

  const table = screen.getByRole("tooltip")
  expect(table).toHaveTextContent("IN 5 V")
  // 1k of 11k.
  expect(table).toHaveTextContent("OUT454.55 mV")
})

test("a second parameter gives a trace for each of its values, to show and hide", async () => {
  await open()

  await choose(/^Traces parameter/, "Temperature")
  await detail("Simulations", "44")
  expect(
    screen.getByRole("textbox", { name: "Temperature" }).closest("[inert]")
  ).not.toBeNull()
  // Over the source of x and the temperature, and not over the trimmer.
  expect(screen.getAllByText("Set by the sweep")).toHaveLength(2)
  expect(screen.getByLabelText("Position of RV1").closest("[inert]")).toBeNull()
  await run()
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent("75 °C984.09 mV")

  await user.click(await screen.findByRole("checkbox", { name: "75 °C" }))
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent("50 °C959.09 mV")
  expect(screen.getByRole("tooltip")).not.toHaveTextContent("75 °C")
})

test("the sweep and its channels are saved with the project, like any other change", async () => {
  await open()
  await fill("Swept to", "5")
  await user.click(button("Add a channel"))
  await detail("Points", "6")
  expect(backend.changes).toEqual([])

  await user.click(button("Save"))
  await waitFor(() => expect(button("Save")).toBeDisabled())

  expect(backend.changes).toEqual([
    {
      path: "edits",
      body: {
        version: 1,
        summary: "Sweep IN, choose the channels",
        edits: [
          {
            type: "set_sweep",
            sweep: {
              x: { kind: "voltage", subject: "IN", from: 0, to: 5, step: 1 },
              traces: null,
              isEnabled: true,
            },
          },
          {
            type: "set_channels",
            channels: [
              { reading: "OUT", isAbsolute: false },
              { reading: "I(R1)", isAbsolute: false },
            ],
          },
        ],
      },
    },
  ])
})

test("another channel needs no new measurement, and what it shows can be without its sign", async () => {
  await open()
  await run()
  backend.measurements.length = 0

  await choose(/^Reading of CH1/, "I(R1)")
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent("I(R1)-909.09 µA")
  await user.click(button("Absolute value of CH1"))
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent("|I(R1)|909.09 µA")

  expect(backend.measurements).toHaveLength(0)
  expect(screen.queryByRole("button", outdated)).toBeNull()
})

test("old curves stay to look at, but cannot be read", async () => {
  await open()
  await run()

  act(() => backend.setR1("4k"))

  expect(await screen.findByRole("button", outdated)).toBeVisible()
  pointAt(0.5)
  expect(screen.queryByRole("tooltip")).toBeNull()
  expect(
    screen.queryByRole("button", { name: "Measurement: Valid" })
  ).toBeNull()

  await run()
  expect(screen.queryByRole("button", outdated)).toBeNull()
  pointAt(0.5)
  expect(screen.getByRole("tooltip")).toHaveTextContent("OUT1 V")
})

test("saving the sweep does not make its result old", async () => {
  await open()
  await fill("Swept to", "5")
  await detail("Points", "6")
  await run()

  await user.click(button("Save"))
  await waitFor(() => expect(button("Save")).toBeDisabled())

  await detail("Points", "6")
  expect(screen.queryByRole("button", outdated)).toBeNull()
})

test("it says how far it is, and can be stopped", async () => {
  await open()
  backend.holdMeasurements()

  await user.click(button("Run"))
  expect(await screen.findByText("0 of 11")).toBeVisible()
  await user.click(button("Cancel"))

  expect(button("Run")).toBeEnabled()
  expect(screen.getByText("Run the sweep to see its curves.")).toBeVisible()
})

test("a point without an answer is marked, and says why", async () => {
  backend.failedPoints = [5]
  await open()
  await user.click(button("Run"))
  await screen.findByRole("button", { name: "Measurement: 1 of 11 failed" })

  expect(chart().querySelectorAll("[data-mark]")).toHaveLength(1)
  pointAt(0.5)

  const table = screen.getByRole("tooltip")
  expect(table).toHaveTextContent("OUT–")
  expect(table).toHaveTextContent("It does not add up.")
})

test("what cannot be swept says why and cannot run", async () => {
  await open()

  await fill("Swept to", "-5")

  expect(await screen.findByText("IN has to go up.")).toBeVisible()
  expect(button("Run")).toBeDisabled()
})

test("Ctrl+Enter runs with what is being typed", async () => {
  await open()
  const field = screen.getByRole("textbox", { name: "Swept to" })
  await user.clear(field)
  await user.type(field, "5{Control>}{Enter}{/Control}")

  await isValid()
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent("IN 5 V")
})

test("a click on Run counts what was typed just before it", async () => {
  await open()
  const field = screen.getByRole("textbox", { name: "Swept to" })
  await user.clear(field)
  await user.type(field, "5")

  await run()
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent("IN 5 V")
})

test("the parameters change places, with steps that are of use there", async () => {
  await open()
  expect(button("Swap parameter and traces")).toBeDisabled()
  await choose(/^Traces parameter/, "Temperature")
  await detail("Traces", "4")

  await user.click(button("Swap parameter and traces"))

  await detail("Simulations", "418")
  expect(screen.getByRole("textbox", { name: "Swept step" })).toHaveValue("2")
  expect(screen.getByText(/The swap changed the step from/)).toHaveTextContent(
    "from 25 °C to 2 °C: a curve needs more points."
  )

  // Back, with everything as it was.
  await user.click(button("Swap parameter and traces"))
  await detail("Simulations", "44")
  expect(screen.getByRole("textbox", { name: "Traces step" })).toHaveValue("25")
  expect(screen.queryByText(/The swap changed/)).toBeNull()
})

test("the help of a section lights up the setting that somebody is on", async () => {
  await open()
  const lit = () =>
    screen.getByRole("dialog").querySelector("[aria-current] dt")?.textContent

  await user.click(button("Help: Step"))
  const card = await screen.findByRole("dialog")
  expect(card).toHaveTextContent(/misses a peak/)
  expect(lit()).toBe("Step")

  // Pinned, it stays while the settings change.
  await user.click(within(card).getByRole("button", { name: "Keep open" }))
  await user.click(screen.getByRole("textbox", { name: "Swept from" }))
  expect(lit()).toBe("From")
  await user.keyboard("{Escape}")
  expect(screen.queryByRole("dialog")).toBeNull()
})

test("the parameter of the x-axis cannot be chosen for the traces too", async () => {
  await open()
  await user.click(screen.getByRole("combobox", { name: /^Traces parameter/ }))
  const taken = await screen.findByRole("option", { name: /On the parameter/ })
  expect(taken).toHaveAttribute("aria-disabled", "true")
  await user.click(taken)
  expect(
    screen.getByRole("combobox", { name: /^Traces parameter/ })
  ).toHaveAccessibleName(/None$/)
})

test("a range goes by a step or by a number of points with both ends", async () => {
  await open()
  const field = (name: string) => screen.getByRole("textbox", { name })
  await user.click(
    within(screen.getByRole("group", { name: "Swept spacing" })).getByRole(
      "button",
      { name: "Points" }
    )
  )
  // As many as the step gave.
  expect(field("Swept points")).toHaveValue("11")

  await fill("Swept points", "3")
  await detail("Points", "3")
  await fill("Swept to", "100")
  await detail("Points", "3")

  await user.click(
    within(screen.getByRole("group", { name: "Swept spacing" })).getByRole(
      "button",
      { name: "Step" }
    )
  )
  expect(field("Swept step")).toHaveValue("50")
  await detail("Points", "3")
})

test("a range can have points each the same factor apart, or the values themselves", async () => {
  await open()
  const field = (name: string) => screen.getByRole("textbox", { name })
  const spacing = (name: string) =>
    user.click(
      within(screen.getByRole("group", { name: "Swept spacing" })).getByRole(
        "button",
        { name }
      )
    )

  await spacing("Log")
  // It starts above 0, and keeps as many points as the step gave.
  expect(field("Swept from")).toHaveValue("10")
  expect(field("Swept points")).toHaveValue("11")
  await fill("Swept from", "1m")
  await fill("Swept points", "5")
  await detail("Points", "5")

  await spacing("List")
  expect(field("Swept values")).toHaveValue("1 mV, 10 mV, 100 mV, 1 V, 10 V")
  expect(screen.queryByRole("textbox", { name: "Swept from" })).toBeNull()
  await fill("Swept values", "3, 1, 2.5k")
  expect(field("Swept values")).toHaveValue("3 V, 1 V, 2.5 kV")
  await detail("Points", "3")
  await fill("Swept values", "1, two")
  expect(field("Swept values")).toHaveAttribute("aria-invalid", "true")
  await user.keyboard("{Escape}")

  await spacing("Points")
  expect(field("Swept from")).toHaveValue("1")
  expect(field("Swept points")).toHaveValue("5")
})
