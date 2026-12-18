import { screen, waitFor } from "@testing-library/react"
import { expect, test } from "vitest"

import { chart, open, run } from "@/test/acPage"
import {
  backend,
  button,
  choose,
  hasNotice,
  notice,
  user,
} from "@/test/simulationPage"

const callouts = () =>
  [...chart().querySelectorAll("[data-callout]")].map((c) => c.textContent)

test("−3 dB points show when somebody asks for them, from the reference that was chosen", async () => {
  await open()
  await run()
  expect(callouts()).toEqual([])

  await user.click(button("View"))
  await choose(/^−3 dB points: Off/, "From the gain at a frequency")
  await waitFor(() =>
    expect(callouts()).toEqual([
      "0 dB = -3.01 dB at 1 kHz",
      "−3 dB at 1.73 kHz",
    ])
  )
  await notice("No −3 dB point below 1000 Hz.")
  await user.click(button("View"))

  const field = screen.getByRole("textbox", {
    name: "Frequency of the reference",
  })
  await user.clear(field)
  await user.type(field, "10 Hz{Enter}")
  await waitFor(() => expect(callouts()).toContain("−3 dB at 1 kHz"))

  // Without another measurement.
  backend.measurements.length = 0
  await choose(/^−3 dB points: From the gain/, "Off")
  expect(callouts()).toEqual([])
  expect(await hasNotice("No −3 dB point below 1000 Hz.")).toBe(false)
  expect(backend.measurements).toEqual([])
})

test("−3 dB points of another reference never show as those of the one that is chosen", async () => {
  await open()
  await run()
  await user.click(button("View"))
  await choose(/^−3 dB points: Off/, "From the gain at a frequency")
  await waitFor(() => expect(callouts()).toHaveLength(2))

  backend.holdMeasurements()
  await choose(/^−3 dB points: From the gain/, "From the highest gain")
  await screen.findByRole("button", { name: "Cancel" })
  expect(callouts()).toEqual([])

  backend.letGo()
  await waitFor(() => expect(callouts()).toContain("−3 dB at 1 kHz"))
})

test("−3 dB points need a gain that is in sight", async () => {
  await open()
  await run()
  await user.click(button("View"))
  await choose(/^−3 dB points: Off/, "From the highest gain")
  await waitFor(() => expect(callouts()).toHaveLength(2))
  await user.keyboard("{Escape}")

  await user.click(button("Hide CH1"))
  expect(callouts()).toEqual([])
  await user.click(button("View"))
  expect(screen.getByText(/There is none in sight/)).toBeVisible()
})
