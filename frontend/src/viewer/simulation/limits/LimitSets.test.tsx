import { screen, waitFor, within } from "@testing-library/react"
import { expect, test } from "vitest"

import { open, section, type, startFor, addLimits } from "@/test/limitsPage"
import { backend, button, user } from "@/test/simulationPage"

test("limits are not saved until Save, with the parts that were chosen for them", async () => {
  await open()
  await addLimits("250 mW")
  await screen.findByText("1 of 2 parts have limits")
  expect(backend.changes).toEqual([])

  await user.click(button("Save"))
  await waitFor(() => expect(button("Save")).toBeDisabled())

  expect(backend.changes).toMatchObject([
    {
      body: {
        summary: "Set the limits Metal film, give R1 the limits Metal film",
        edits: [
          {
            type: "set_limits",
            name: "Metal film",
            set: {
              value: null,
              source: "Vishay MRS25",
              limits: [
                {
                  kind: "power",
                  max: 0.25,
                  at: { celsius: 70, of: "ambient", zeroAt: 155 },
                },
              ],
            },
          },
          { type: "use_limits", references: ["R1"], limits: "Metal film" },
        ],
      },
    },
  ])
})

test("a power without its temperature cannot be set, and a refusal leaves what was typed", async () => {
  await open()
  await startFor("R1 · 10k")
  await type("Name", "Metal film")
  await type("Max in V of Voltage", "200")
  await type("Max in W of Power", "250 mW")
  expect(button("Set")).toBeDisabled()

  await user.clear(screen.getByRole("textbox", { name: "Max in W of Power" }))
  await user.click(button("Set"))

  expect(await screen.findByRole("alert")).toHaveTextContent("Say where from.")
  expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue(
    "Metal film"
  )
})

test("limits that are gone leave a warning at the part that had them", async () => {
  await open()
  await addLimits("250 mW")
  await screen.findByText("1 of 2 parts have limits")

  await user.click(
    within(section()).getByRole("button", { name: /^Metal film/ })
  )
  await user.click(button("Remove"))

  expect(
    await screen.findByText("There are no limits called Metal film.")
  ).toBeVisible()
  expect(section()).toHaveTextContent("0 of 2 parts have limits")
})

test("a limit that somebody changes starts with all of its digits", async () => {
  await open()
  await addLimits("12.3456 mW")
  await screen.findByText("1 of 2 parts have limits")

  await user.click(
    within(section()).getByRole("button", { name: /^Metal film/ })
  )

  expect(
    screen.getByRole("textbox", { name: "Max in W of Power" })
  ).toHaveValue("12.3456 mW")
})

test("a peak goes with the pulses that it is given for", async () => {
  await open()
  await startFor("R1 · 10k")
  await type("Name", "Pulsed")
  await type("Datasheet", "Test")
  expect(
    screen.queryByRole("textbox", { name: /^Duty cycle/ })
  ).not.toBeInTheDocument()
  await type("Max in A of Forward current, peak", "3")
  await type("Pulse of Forward current, peak", "5 ms")
  await type("Duty cycle of Forward current, peak", "10 %")
  await user.click(button("Set"))
  await screen.findByText("1 of 2 parts have limits")

  await user.click(within(section()).getByRole("button", { name: /^Pulsed/ }))
  const value = (name: string) => screen.getByRole("textbox", { name })
  expect(value("Pulse of Forward current, peak")).toHaveValue("5 ms")
  expect(value("Duty cycle of Forward current, peak")).toHaveValue("10")
})
