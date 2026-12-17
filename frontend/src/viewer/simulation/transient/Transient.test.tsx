import { screen, waitFor } from "@testing-library/react"
import { expect, test } from "vitest"

import {
  button,
  choose,
  fill,
  section,
  sweep,
  user,
} from "@/test/simulationPage"
import { open, openWithSignal, run, lastSettings } from "@/test/transientPage"

test("it can be measured once a source has a signal", async () => {
  await open()
  expect(button("Run")).toBeDisabled()
  expect(screen.getByText("No source has a signal yet.")).toBeVisible()

  await choose("Add a signal", "IN")
  await run()

  expect(lastSettings().signals).toHaveLength(1)
  expect(button("Measurement: Valid")).toBeVisible()
  // The sources say it too, as that is where its direct voltage is.
  expect(
    section("DC sources").getByText("From t = 0: Sine, 10 V to 12 V")
  ).toBeVisible()
})

test("several sources have a signal at the same time, each with its own", async () => {
  await openWithSignal()
  await choose("Add a signal", "I1")
  await choose(/^Signal on IN/, "Square")
  await screen.findByRole("textbox", { name: "Duty cycle of IN" })
  await fill("High of IN", "5")
  await fill("Rise of IN", "200n")
  await fill("Frequency of I1", "20k")
  await run()

  expect(lastSettings().signals).toMatchObject([
    {
      subject: "IN",
      waveform: { type: "square", high: 5, rise: 2e-7, fall: 2e-7 },
    },
    { subject: "I1", waveform: { type: "sine", hertz: 20000 } },
  ])

  await user.click(button("Remove the signal on I1"))
  await waitFor(() =>
    expect(
      screen.queryByRole("textbox", { name: "Frequency of I1" })
    ).toBeNull()
  )
})

test("an edge that is too short to see is told and not drawn longer", async () => {
  await openWithSignal()

  expect(
    await screen.findByText(
      "To scale: an edge of 1 µs is too short to see here."
    )
  ).toBeVisible()
})

test("stop and max step fit the signals by themselves until somebody fills them in", async () => {
  await openWithSignal()
  const stop = screen.getByRole("textbox", { name: "Stop" })
  expect(stop).toHaveValue("")
  await waitFor(() =>
    expect(stop).toHaveAttribute("placeholder", "Auto · 3 ms")
  )
  expect(screen.getByText("3,000 steps or more")).toBeVisible()

  await fill("Stop", "5m")
  expect(stop).toHaveValue("5 ms")
  expect(await screen.findByText("5,000 steps or more")).toBeVisible()

  await user.click(button("Stop by itself"))
  expect(stop).toHaveValue("")
})

test("without the accuracy check that is told where the result is", async () => {
  await openWithSignal()
  await user.click(button("Advanced"))
  await user.click(screen.getByRole("switch", { name: "Accuracy check" }))
  expect(screen.getByText("Off: no error is known")).toBeVisible()
  await run()

  expect(button("Measurement: Accuracy not checked")).toBeVisible()
  expect(screen.getByRole("list", { name: "Notes" })).toHaveTextContent(
    "The accuracy check is off, so nothing is known of the error."
  )
})

test("a field of a signal that the traces set says so, and keeps its value", async () => {
  await openWithSignal()
  await sweep("IN · Amplitude")
  const signals = section("Signals")
  expect(await signals.findByText("By sweep")).toBeVisible()
  await run()
  expect(lastSettings()).toMatchObject({
    signals: [{ waveform: { amplitude: 1 } }],
    traces: { kind: "signalVoltage", subject: "IN" },
  })

  await user.click(screen.getByRole("switch", { name: "Sweep" }))
  await waitFor(() => expect(signals.queryByText("By sweep")).toBeNull())
  expect(screen.getByRole("textbox", { name: "Amplitude of IN" })).toHaveValue(
    "1 V"
  )
})

test("a sweep of a source with a signal tells that the signal stays", async () => {
  await openWithSignal()
  await sweep("IN · Voltage")

  expect(
    await section("Sweep").findByText(
      /^This changes IN before t = 0 only: its signal stays as it is/
    )
  ).toBeVisible()
})

test("without a parameter the sweep only shows its switch", async () => {
  await openWithSignal()
  const parameter = () =>
    screen.queryByRole("combobox", { name: /^Sweep parameter/ })
  expect(parameter()).toBeNull()

  await sweep("Temperature")
  expect(parameter()).toBeVisible()

  await user.click(screen.getByRole("switch", { name: "Sweep" }))
  await waitFor(() => expect(parameter()).toBeNull())
  await user.click(screen.getByRole("switch", { name: "Sweep" }))
  expect(
    await screen.findByRole("combobox", { name: /^Sweep parameter/ })
  ).toHaveTextContent("Temperature")
})

test("rise and fall are one setting until somebody takes them apart", async () => {
  await openWithSignal()
  await choose(/^Signal on IN/, "Square")
  const value = (name: string) => screen.getByRole("textbox", { name })
  await waitFor(() => expect(value("Rise of IN")).toHaveValue("1 µs"))

  await fill("Rise of IN", "200n")
  expect(value("Fall of IN")).toHaveValue("200 ns")

  const link = button("Rise and fall of IN are the same")
  await user.click(link)
  await fill("Fall of IN", "300n")
  expect(value("Rise of IN")).toHaveValue("200 ns")
  expect(link).toHaveAttribute("aria-pressed", "false")

  await user.click(link)
  expect(value("Fall of IN")).toHaveValue("200 ns")
})

test("the status says valid, and explains what is known of the error", async () => {
  await openWithSignal()
  await run()
  await user.click(button("Measurement: Valid"))

  const about = await screen.findByRole("dialog", { name: "Valid" })
  expect(about).toHaveTextContent("How far the calculation can be off")
  expect(about).toHaveTextContent("OUT±15 mV")
})
