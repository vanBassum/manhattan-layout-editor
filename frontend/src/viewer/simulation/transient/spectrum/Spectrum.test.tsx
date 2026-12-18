import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { expect, test } from "vitest"

import {
  backend,
  button,
  choose,
  fill,
  section,
  sweep,
  user,
} from "@/test/simulationPage"
import { openWithSignal, run, settled } from "@/test/transientPage"

/** A measurement of 30 ms: 30 periods, and the spectrum of the last 20. */
async function measured() {
  await openWithSignal()
  await fill("Stop", "30m")
  await run()
}

/** The other one with that name opens its settings. */
const viewButton = () =>
  screen
    .getAllByRole("button", { name: "Spectrum" })
    .find((each) => each.hasAttribute("aria-pressed"))!

const toSpectrum = async () => {
  await user.click(viewButton())
  await screen.findByRole("group", { name: "Spectrum" })
}

const measurements = () =>
  within(screen.getByRole("region", { name: "Measurements" }))

/** What is in the design now, or is about to be. */
const lastSpectrum = () =>
  backend.measurements
    .at(-1)!
    .changes.map(({ edit }) => edit)
    .find(({ type }) => type === "set_spectrum")

test("the spectrum is of the same measurement, with its distortion and harmonics", async () => {
  await measured()
  const before = backend.measurements.length
  await toSpectrum()

  const bar = measurements()
  expect(bar.getByText("THD").parentElement).toHaveTextContent("THD1 %")
  expect(bar.getByText("H2").parentElement).toHaveTextContent("H2-60.0 dBc")
  expect(bar.getByText("Reliable down to").parentElement).toHaveTextContent(
    "-100.0 dBc"
  )
  expect(screen.getByText("10 ms – 30 ms")).toBeVisible()
  expect(button("Measurement: Valid")).toBeVisible()
  expect(backend.measurements).toHaveLength(before)

  // The output is one of two channels with the same axis: 0 to 10.4 kHz over the width.
  fireEvent.pointerMove(screen.getByRole("group", { name: "Spectrum" }), {
    clientX: 68 + (2.98 / 10.4) * 712,
    clientY: 100,
  })
  const table = screen.getByRole("tooltip")
  expect(table).toHaveTextContent("H3 · 3 kHz")
  expect(table).toHaveTextContent("OUT-40 dBc")
})

test("too short a measurement has no spectrum, and a button makes it longer", async () => {
  await openWithSignal()
  await run()
  await user.click(viewButton())
  expect(
    await screen.findByText(
      "A spectrum needs at least 4 periods, and there are 3."
    )
  ).toBeVisible()

  await user.click(button("Set Stop to 30 ms"))
  expect(screen.getByRole("textbox", { name: "Stop" })).toHaveValue("30m")
  await waitFor(() => expect(button("Run")).toBeEnabled())
  await user.click(button("Run"))
  await waitFor(() => expect(measurements().getByText("THD")).toBeVisible())
})

test("another part is measured by itself, and the curves stay what they are", async () => {
  await measured()
  await toSpectrum()
  expect(section("Spectrum").getByText(/Bins of 50 Hz/)).toHaveTextContent(
    "Bins of 50 Hz · tells apart what is 150 Hz apart"
  )
  await fill("Periods", "10")
  await fill("Up to", "8k")
  await choose(/^Window/, "Hann")

  await waitFor(() =>
    expect(lastSpectrum()).toEqual({
      type: "set_spectrum",
      spectrum: { periods: 10, upTo: 8000, window: "hann" },
    })
  )
  expect(
    await screen.findByText("Bins of 100 Hz · tells apart what is 200 Hz apart")
  ).toBeVisible()
  expect(screen.getByText("20 ms – 30 ms")).toBeVisible()
  await waitFor(() => expect(button("Measurement: Valid")).toBeVisible())

  await user.click(button("Periods by itself"))
  expect(screen.getByRole("textbox", { name: "Periods" })).toHaveValue("")
})

test("the window moves by whole periods, with the keyboard too", async () => {
  await measured()
  await toSpectrum()
  screen.getByRole("slider", { name: "End of the analysis window" }).focus()
  await user.keyboard("{ArrowLeft}")
  expect(await screen.findByText("10 ms – 29 ms")).toBeVisible()
  expect(screen.getByRole("textbox", { name: "Ends at" })).toHaveValue("29m")

  const strip = screen.getByRole("slider", { name: "Analysis window" })
  strip.parentElement!.getBoundingClientRect = () => new DOMRect(0, 0, 800, 48)
  // A width of 800 for 30 ms: to the left by 3 periods.
  fireEvent.pointerDown(strip, { clientX: 400, button: 0 })
  fireEvent.pointerMove(strip, { clientX: 400 - 80 })
  expect(screen.getByText("7 ms – 26 ms")).toBeVisible()
  fireEvent.pointerUp(strip)
  await waitFor(() =>
    expect(lastSpectrum()).toMatchObject({
      spectrum: { periods: 19, endsAt: 0.026 },
    })
  )
})

test("a distortion that still changes shows with a warning", async () => {
  backend.isSettled = false
  await measured()
  expect(button("Measurement: Valid")).toBeVisible()
  await toSpectrum()

  expect(button("Measurement: Not settled")).toBeVisible()
  expect(measurements().getByText("1 %")).toHaveClass("text-warning")
  expect(screen.getByRole("list", { name: "Notes" })).toHaveTextContent(
    "OUT: The THD still changes"
  )
})

test("every trace has its spectrum, and one that is hidden does not count", async () => {
  await openWithSignal()
  await sweep("Temperature")
  await fill("Stop", "30m")
  await run()
  await toSpectrum()
  expect(measurements().getByText("1 % – 4 %")).toBeVisible()

  await user.click(button("View"))
  await user.click(await screen.findByRole("checkbox", { name: "75 °C" }))
  expect(measurements().getByText("1 % – 3 %")).toBeVisible()
})

test("another scale only changes how it looks", async () => {
  await measured()
  await toSpectrum()
  const before = backend.measurements.length
  await user.click(button("View"))
  await choose(/^Scale of the spectrum/, "V RMS, or A RMS")
  await user.click(screen.getByRole("checkbox", { name: "DC, at 0 Hz" }))
  await user.keyboard("{Escape}")

  fireEvent.pointerMove(screen.getByRole("group", { name: "Spectrum" }), {
    clientX: 68,
    clientY: 100,
  })
  expect(screen.getByRole("tooltip")).toHaveTextContent("OUT5 V")
  await settled()
  expect(backend.measurements).toHaveLength(before)
})

test("both axes can be logarithmic, but decibels are that already, so then it is not offered", async () => {
  await measured()
  await toSpectrum()
  await user.click(button("View"))
  // Less than three decades: then there are lines at 2 and 5 times too.
  await user.click(screen.getByRole("checkbox", { name: "Logarithmic x-axis" }))
  expect(
    screen.queryByRole("checkbox", { name: "Logarithmic y-axis" })
  ).toBeNull()

  await choose(/^Scale of the spectrum/, "V RMS, or A RMS")
  const logY = screen.getByRole("checkbox", { name: "Logarithmic y-axis" })
  await user.click(logY)
  expect(logY).toBeChecked()
  await user.keyboard("{Escape}")
  expect(screen.getByRole("group", { name: "Spectrum" })).toBeVisible()
})

test("a power has no spectrum, and its channel says so", async () => {
  await measured()
  await choose(/^Reading of CH2/, "P(R1)")
  await toSpectrum()
  await user.click(
    within(screen.getByRole("group", { name: "CH2" })).getAllByRole("button")[0]
  )
  expect(
    await screen.findByText(/Only a voltage or a current has a spectrum/)
  ).toBeVisible()
})

test("a table has every harmonic side by side, and says which are too small to know", async () => {
  await measured()
  await toSpectrum()
  await user.click(button("Harmonics"))

  const rows = within(screen.getByRole("region", { name: "Harmonics" }))
    .getAllByRole("row")
    .map(({ textContent }) => textContent)
  const below = (text: string) => text.repeat(7)
  expect(rows).toEqual([
    "H1H2H3H4H5H6H7H8H9H10THD",
    "Frequency1 kHz2 kHz3 kHz4 kHz5 kHz6 kHz7 kHz8 kHz9 kHz10 kHz",
    `RMS1 V1 mV10 mV${below("< 10 µV")}`,
    `dBc0.0-60.0-40.0${below("< -100.0")}`,
    `%1000.11${below("< 0.001")}1`,
  ])
  await choose(/^Channel of the harmonics/, "CH1 IN")
  expect(button("Harmonics")).toHaveAttribute("aria-pressed", "true")
})

test("the settings of the spectrum are only there while it is shown", async () => {
  await measured()
  expect(screen.queryByRole("region", { name: "Spectrum" })).toBeNull()
  await toSpectrum()
  expect(screen.getByRole("region", { name: "Spectrum" })).toBeVisible()
})
