import { screen, within } from "@testing-library/react"
import { expect, test } from "vitest"

import {
  backend,
  button,
  choose,
  fill,
  sweep,
  user,
} from "@/test/simulationPage"
import {
  openWithSignal,
  pointAt,
  pointAtScreen,
  run,
  settled,
} from "@/test/transientPage"

const timePerDivision = () =>
  screen.getByRole("combobox", { name: /^Time per division/ })

const position = () => screen.getByRole("textbox", { name: "Position" })

const asIfNothingHappened = () => [
  backend.measurements.length,
  backend.changes.length,
]

test("the knobs of the oscilloscope change what is seen, and never the simulation", async () => {
  await openWithSignal()
  await run()
  await settled()
  const before = asIfNothingHappened()
  expect(timePerDivision()).toHaveTextContent("400 µs/div")

  await user.click(button("More time on the screen"))
  expect(timePerDivision()).toHaveTextContent("500 µs/div")
  await choose(/^Time per division/, "200 µs/div")
  await fill("Position", "0")
  // The trigger is at 1 ms, in the middle.
  pointAtScreen(0.5)
  expect(screen.getByRole("tooltip")).toHaveTextContent("Time 0 s (1 ms)")

  await fill("Position", "300u")
  pointAtScreen(0.5)
  expect(screen.getByRole("tooltip")).toHaveTextContent("+300 µs (1.3 ms)")

  await user.click(button("Falling"))
  await choose(/^Coupling of CH1/, "AC")
  await fill("Offset of CH1", "2")
  expect(
    screen.getByRole("combobox", { name: /^Scale of CH1/ })
  ).toHaveTextContent("5 V/div")
  expect(
    screen.queryByRole("button", { name: "Measurement: Outdated" })
  ).toBeNull()
  expect(asIfNothingHappened()).toEqual(before)
})

test("the trigger can look at another level, find nothing, and be off", async () => {
  await openWithSignal()
  await run()

  await fill("Level of the trigger", "15")
  await fill("Position", "0")
  pointAtScreen(0.5)
  expect(screen.getByRole("tooltip")).toHaveTextContent(/\(2\.0[45] ms\)/)

  await fill("Level of the trigger", "50")
  expect(
    screen.getByText(
      "It never goes through that level, so the time is from the start."
    )
  ).toBeVisible()

  await choose(/^Trigger/, "Off")
  await user.click(button("Fit"))
  expect(position()).toHaveValue("1.5 ms")
  pointAtScreen(0.5)
  expect(screen.getByRole("tooltip")).toHaveTextContent(/^Time 1\.5 ms(?! \()/)
})

test("what is always there is left out with AC, and comes back in a file", async () => {
  await openWithSignal()
  await run()
  await choose(/^Coupling of CH1/, "AC")

  // Its mean is 5 V.
  pointAt(2.5 / 3)
  expect(screen.getByRole("tooltip")).toHaveTextContent("IN5 V")
})

const measurements = () => screen.getByRole("region", { name: "Measurements" })

test("the measurements of the output are there, and others can be chosen", async () => {
  await openWithSignal()
  await run()
  expect(measurements()).toHaveTextContent(
    "CH2Vpp2 VFrequency1 kHzRise820 nsFall815 nsOvershoot0 %"
  )

  await user.click(button("Remove Overshoot of CH2"))
  await user.click(
    within(measurements()).getByRole("combobox", { name: "Add a measurement" })
  )
  // The first channel is first.
  await user.click((await screen.findAllByRole("option", { name: "RMS" }))[0])
  expect(measurements()).toHaveTextContent(
    "CH1RMS7 VCH2Vpp2 VFrequency1 kHzRise820 nsFall815 ns"
  )

  await user.click(button("Measurements"))
  expect(screen.queryByRole("region", { name: "Measurements" })).toBeNull()
})

test("with more traces a measurement is from the lowest to the highest of those in sight", async () => {
  await openWithSignal()
  await sweep("Temperature")
  await fill("Sweep to", "50")
  await fill("Sweep step", "50")
  await run()

  expect(measurements()).toHaveTextContent("Rise820 ns – 1.64 µs")
})

test("the help of the oscilloscope lights up the knob that somebody is on", async () => {
  await openWithSignal()
  await run()
  await settled()
  const lit = () =>
    screen.getByRole("dialog").querySelector("[aria-current] dt")?.textContent

  await user.click(button("Help: Oscilloscope"))
  const card = await screen.findByRole("dialog")
  await user.click(within(card).getByRole("button", { name: "Keep open" }))
  await user.click(position())
  expect(lit()).toBe("Position")
  await user.hover(timePerDivision())
  expect(lit()).toBe("Time/div")
})
