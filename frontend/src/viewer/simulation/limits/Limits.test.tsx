import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { expect, test } from "vitest"

import { open, section, status, addLimits } from "@/test/limitsPage"
import { button, detail, user } from "@/test/simulationPage"

test("a part with too much is listed, and the measurement stays valid", async () => {
  await open()
  expect(section()).toHaveTextContent("Not checked: R1, R2")

  await addLimits("5 mW")

  expect(await screen.findByText("1 exceeded")).toBeVisible()
  expect(section()).toHaveTextContent("R1: power 10 mW, 5 mW allowed")
  expect(section()).toHaveTextContent("Not checked: R2")
  expect(status()).toHaveTextContent("Valid")

  // Too much for a part is no failed simulation.
  await user.click(status())
  const told = await screen.findByRole("dialog")
  expect(
    within(told).getByRole("region", { name: "Component limits" })
  ).toHaveTextContent("R1: power 10 mW, 5 mW allowed")
  expect(within(told).queryByRole("region", { name: "Simulation" })).toBeNull()
})

test("pointing at a part tells how much of its limits it uses", async () => {
  await open()
  await addLimits("8 mW")
  await screen.findByText("1 exceeded")

  await user.hover(screen.getByText("R1 10k"))

  const card = await screen.findByRole("dialog", { name: "R1" })
  await waitFor(() => expect(card).toHaveTextContent("Power10 mW"))
  expect(card).toHaveTextContent("Power limit exceeded10 / 8 mW125 %")
  expect(card).toHaveTextContent("Limits: Vishay MRS25")

  // There is more to say in a card that stays.
  expect(card).not.toHaveTextContent("Not checked")
  await user.click(screen.getByText("R1 10k"))
  const probe = screen.getByRole("region", { name: "Probe on R1" })
  expect(probe).toHaveTextContent("In air of 25 °C.")
  expect(probe).toHaveTextContent("Not checked: Vmax")
})

test("what cannot be said is never shown as good", async () => {
  await open()

  await addLimits("250 mW", "Case (TC)")

  await screen.findByText("1 of 2 parts have limits")
  expect(section()).toHaveTextContent(
    "R1: Not certain: power: The case is not known."
  )
})

test("a graph marks where it is too much, also when no channel shows it", async () => {
  await open()
  // Over 5 mW from 8 V on.
  await addLimits("5 mW")
  await user.click(screen.getByRole("switch", { name: "Sweep" }))
  await detail("Points", "11")
  await user.click(button("Run"))
  await screen.findByRole("button", { name: "Measurement: Valid" })

  const chart = screen.getByRole("group", { name: "Parameter sweep" })
  expect(chart.querySelectorAll("[data-limit-area]")).toHaveLength(1)
  expect(chart.querySelector("[data-limit]")).toHaveTextContent("R1 · 5 mW8 V")
  expect(chart.querySelectorAll("[data-mark]")).toHaveLength(0)
  const pointAt = (part: number) =>
    fireEvent.pointerMove(chart, { clientX: 68 + part * 712, clientY: 100 })
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent(
    "Limits at cursorR18.26 / 5 mW165 %"
  )
  pointAt(0.5)
  expect(screen.getByRole("tooltip")).not.toHaveTextContent("Limits")
  expect(section()).toHaveTextContent("at IN 10 V")
})
