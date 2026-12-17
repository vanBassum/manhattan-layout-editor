import { cleanup, screen, waitFor, within } from "@testing-library/react"
import { expect, test } from "vitest"

import { open, run, pointAt } from "@/test/acPage"
import {
  backend,
  button,
  choose,
  openPage,
  sweep,
  user,
} from "@/test/simulationPage"

const channel = (name: string) => screen.getByRole("group", { name })

test("nothing is measured until somebody chooses where the signal comes in", async () => {
  await openPage()
  await choose(/^Analysis/, "Frequency response (AC)")

  expect(
    await screen.findAllByText(
      "Choose where the signal comes in. There are IN."
    )
  ).not.toHaveLength(0)
  expect(button("Run")).toBeDisabled()

  await choose(/^Source of the signal/, "IN")
  await waitFor(() => expect(button("Run")).toBeEnabled())
  expect(screen.getByText("41 frequencies, 10 per decade")).toBeVisible()
})

test("the gain and the phase are read at a frequency, with round numbers", async () => {
  await open()
  await run()

  // Half of four decades from 10 Hz.
  pointAt(0.5)
  const table = screen.getByRole("tooltip")
  expect(table).toHaveTextContent("Frequency 1 kHz")
  expect(table).toHaveTextContent("Gain OUT / IN-3.0103 dB")
  expect(table).toHaveTextContent("Phase OUT / IN-45 °")

  pointAt(0.525)
  expect(screen.getByRole("tooltip")).toHaveTextContent("Frequency 1.2589 kHz")
  expect(screen.getByRole("button", { name: "Axis Gain" })).toBeVisible()
  expect(screen.getByRole("button", { name: "Axis Phase" })).toBeVisible()
})

test("a third unit waits until an axis is free, and then comes by itself", async () => {
  await open()
  await run()
  backend.measurements.length = 0
  await user.click(button("Add a channel"))
  await choose(/^Quantity of CH3/, "Group delay")

  expect(within(channel("CH3")).getByRole("status")).toHaveTextContent(
    "Hidden for now: both axes are in use, for gain and phase."
  )
  pointAt(0.5)
  expect(screen.getByRole("tooltip")).not.toHaveTextContent("Group delay")

  await user.click(button("Hide CH2"))
  expect(within(channel("CH3")).queryByRole("status")).toBeNull()
  pointAt(0.5)
  expect(screen.getByRole("tooltip")).toHaveTextContent(
    "Group delay OUT / IN79.577 µs"
  )
  // Every quantity of a ratio comes with the first measurement.
  expect(
    backend.measurements.filter((request) => "cutoff" in request)
  ).toHaveLength(0)
})

test("the direct voltage of the source and the signal on top of it are told apart", async () => {
  await open()

  const signal = within(screen.getByRole("region", { name: "AC signal" }))
  const sources = within(screen.getByRole("region", { name: "DC sources" }))
  expect(signal.getByText("On top of the 11 V DC of IN.")).toBeVisible()
  expect(sources.getByText("+ 1 V AC, see AC signal")).toBeVisible()

  const field = signal.getByRole("textbox", { name: "AC amplitude" })
  await user.clear(field)
  await user.type(field, "0.5{Enter}")
  expect(await sources.findByText("+ 500 mV AC, see AC signal")).toBeVisible()
  expect(sources.getByLabelText("Voltage of IN")).toHaveValue("11")

  // At rest there is no signal.
  await choose(/^Analysis/, "DC operating point")
  await waitFor(() => expect(screen.queryByText(/V AC/)).toBeNull())
})

test("another ratio is measured by itself, once the circuit was", async () => {
  await open()
  await run()
  await choose(/^Reading of CH1/, "I(R1)")

  // A current divided by a voltage has no gain in dB.
  expect(
    screen.getByRole("combobox", { name: "Quantity of CH1: Magnitude" })
  ).toBeVisible()
  await waitFor(() => {
    pointAt(0.5)
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "Magnitude I(R1) / IN"
    )
  })
})

const asked = () =>
  backend.measurements.filter((request) => "cutoff" in request).length

async function addCurrent() {
  await user.click(button("Add a channel"))
  await choose(/^Reading of CH3/, "I(R1)")
}

test("a channel that comes back after another run is measured again", async () => {
  await open()
  await run()
  await addCurrent()
  await waitFor(() => expect(asked()).toBe(2))
  await user.click(button("Remove CH3"))
  const field = screen.getByRole("textbox", { name: "Voltage of IN" })
  await user.clear(field)
  await user.type(field, "5{Enter}")
  await screen.findByText(/The circuit or the settings changed/)
  await waitFor(() => expect(button("Run")).toBeEnabled())
  await run()
  expect(asked()).toBe(3)

  await addCurrent()
  await waitFor(() => expect(asked()).toBe(4))
  expect(
    await screen.findByRole("button", { name: "Measurement: Valid" })
  ).toBeVisible()
})

test("a result is not called valid as long as a channel is not in it, and that is asked for once", async () => {
  await open()
  await run()
  backend.analysisProblem = "The simulator is busy."
  await addCurrent()

  expect(
    await screen.findByRole("button", { name: "Measurement: Incomplete" })
  ).toBeVisible()
  expect(await screen.findByText("The simulator is busy.")).toBeVisible()
  expect(asked()).toBe(2)

  backend.analysisProblem = null
  await run()
  expect(asked()).toBe(3)
})

test("a change of the circuit makes the curves old, and they are not measured again by themselves", async () => {
  await open()
  await run()
  const before = asked()

  const field = screen.getByRole("textbox", { name: "Highest frequency" })
  await user.clear(field)
  await user.type(field, "1000000{Enter}")

  expect(
    await screen.findByText(/The circuit or the settings changed/)
  ).toBeVisible()
  expect(asked()).toBe(before)
})

test("a trace that failed is told, with the others still there", async () => {
  backend.failedTraces = [1]
  await open()
  await sweep("Temperature")
  await screen.findByText(
    "41 frequencies × 4 traces = 164 points, 10 per decade"
  )
  await user.click(button("Run"))

  await screen.findByRole("button", { name: "Measurement: 1 of 4 failed" })
  expect(screen.getByRole("list", { name: "Notes" })).toHaveTextContent(
    "25 °C: It does not add up."
  )
  pointAt(0.5)
  expect(screen.getByRole("tooltip")).toHaveTextContent("50 °C-53.01 dB-45 °")
  expect(screen.getByText("Set by the sweep")).toBeInTheDocument()
})

test("the settings and the channels are saved with the project, and the analysis is remembered", async () => {
  await open()
  await user.click(button("Remove CH2"))
  await user.click(button("Save"))
  await waitFor(() => expect(button("Save")).toBeDisabled())

  expect(backend.changes).toEqual([
    {
      path: "edits",
      body: {
        version: 1,
        summary:
          "Measure from 10 to 100000 Hz, choose the channels of the frequency response",
        edits: [
          {
            type: "set_ac",
            ac: expect.objectContaining({
              from: 10,
              excitation: { kind: "voltage", subject: "IN" },
            }),
          },
          {
            type: "set_ac_channels",
            channels: [{ reading: "OUT", reference: "IN", quantity: "gain" }],
          },
        ],
      },
    },
  ])

  cleanup()
  await openPage()
  expect(
    screen.getByRole("combobox", { name: "Analysis: Frequency response (AC)" })
  ).toBeVisible()
  expect(await screen.findByRole("group", { name: "CH1" })).toBeVisible()
})
