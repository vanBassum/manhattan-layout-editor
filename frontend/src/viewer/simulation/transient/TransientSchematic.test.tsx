import { fireEvent, screen } from "@testing-library/react"
import { expect, test } from "vitest"

import type { Schemas } from "@/api/client"
import { backend, button, user } from "@/test/simulationPage"
import { openWithSignal, run } from "@/test/transientPage"

/** OUT is 1 V from the second millisecond on. With IN on the same axis up to 20 V, that is near the bottom. */
async function pickMoment() {
  await openWithSignal()
  await user.click(button("Hide CH1"))
  await run()
  for (let y = 20; y < 600; y += 10) {
    const at = {
      clientX: 68 + ((1.5 + 0.6) / 4) * 712,
      clientY: y,
      button: 0,
      pointerId: 1,
    }
    const chart = screen.getByRole("group", { name: "Transient" })
    fireEvent.pointerMove(chart, at)
    fireEvent.pointerDown(chart, at)
    fireEvent.pointerUp(chart, at)
    if (screen.queryByRole("button", { name: "Show in schematic" })) {
      return
    }
  }
  throw new Error("There is no curve to pick a moment on.")
}

test("a moment of a curve shows in the schematic, and others around it without asking again", async () => {
  await pickMoment()
  await user.click(button("Show in schematic"))

  const strip = await screen.findByRole("slider", { name: "Moment" })
  expect(strip).toHaveAttribute("aria-valuetext", "1.5 ms")
  expect(backend.moments).toMatchObject([
    { seconds: 0.0015, trace: null, from: 0, to: 0.003 },
  ])
  // Nothing runs at this moment, so there is no arrow.
  expect(await screen.findByText("5 V")).toBeVisible()
  expect(screen.getByText("0 A")).toBeVisible()
  const arrow = () =>
    document.querySelector('[data-wire="0"] path[d$="Z"]')?.getAttribute("d")
  expect(arrow()).toBeUndefined()

  strip.focus()
  await user.keyboard("{ArrowLeft}")
  expect(strip).toHaveAttribute("aria-valuetext", "1.49 ms")
  expect(screen.getByText("4 V")).toBeVisible()
  expect(screen.getByText("1 mA")).toBeVisible()
  expect(arrow()).toBe("M13 4.8L13.5 5L13 5.2Z")

  await user.keyboard("{End}")
  expect(screen.getByText("7 V")).toBeVisible()
  expect(screen.getByText("2 mA")).toBeVisible()
  expect(arrow()).toBe("M13.5 5.2L13 5L13.5 4.8Z")
  expect(backend.moments).toHaveLength(1)

  // The graph has the moment that was looked at the last.
  await user.click(button("Graph"))
  expect(await screen.findByText("1.52 ms")).toBeVisible()
})

test("letting go of a moment gives the circuit at rest", async () => {
  await pickMoment()
  await user.click(button("Show in schematic"))
  await screen.findByRole("slider", { name: "Moment" })
  await user.click(button("Back to the operating point"))

  expect(screen.queryByRole("slider", { name: "Moment" })).toBeNull()
  expect(
    await screen.findByText(/^The DC operating point, with what is set/)
  ).toBeVisible()
})

const limitOfR1 = {
  part: "R1",
  kind: "voltage",
  unit: "V",
  reading: "V(R1)",
  actual: 18,
  allowed: 12,
  share: 1.5,
  outcome: "exceeded",
  reason: null,
  seconds: 0.00205,
  trace: 0,
  isAverage: false,
  times: 2,
  stretches: [
    {
      from: 0.0015,
      to: 0.0018,
      points: { seconds: [0.0015, 0.0018], actual: [13, 18] },
    },
    {
      from: 0.0024,
      to: 0.0027,
      points: { seconds: [0.0024, 0.0027], actual: [14, 14] },
    },
  ],
} satisfies Schemas["TransientLimitCheck"]

const powerOfR1 = {
  ...limitOfR1,
  kind: "power",
  unit: "W",
  reading: "P(R1)",
  actual: 0.4,
  allowed: 0.25,
  share: 1.6,
  outcome: "unknown",
  reason: "It is above it for a part of the time.",
  times: 0,
  stretches: [],
} satisfies Schemas["TransientLimitCheck"]

test("the graph shows when a part gets too much, and what is unknown is said", async () => {
  backend.transientLimits = {
    ...backend.transientLimits,
    exceeded: [limitOfR1],
    unknown: [powerOfR1],
  }
  await openWithSignal()
  await run()

  const chart = screen.getByRole("group", { name: "Transient" })
  expect(chart.querySelectorAll("[data-limit-area]")).toHaveLength(2)
  expect(chart.querySelector("[data-limit]")).toHaveTextContent(
    "R1 Vmax · 12 V+500 µs"
  )
  const limits = screen.getByRole("region", { name: "Limits" })
  expect(limits).toHaveTextContent("1 exceeded")
  await user.click(screen.getByRole("button", { name: /^Limits/ }))
  expect(limits).toHaveTextContent(
    "R1: voltage 18 V, 12 V allowed, at 2.05 ms, 2 times"
  )
  expect(limits).toHaveTextContent(
    "R1: Not certain: power: It is above it for a part of the time."
  )
})

test("a part in the schematic is held against its limits over all of the time", async () => {
  backend.transientLimits = {
    ...backend.transientLimits,
    exceeded: [limitOfR1],
  }
  await pickMoment()
  await user.click(button("Show in schematic"))
  await screen.findByRole("slider", { name: "Moment" })

  await user.click(screen.getByText("R1 10k"))

  const card = screen.getByRole("region", { name: "Probe on R1" })
  expect(card).toHaveTextContent("Voltage limit exceeded18 / 12 V150 %")
  expect(card).toHaveTextContent(
    "Over the whole measurement, and not at this moment."
  )
})
