import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { beforeEach, expect, test } from "vitest"

import { App } from "@/App"
import { AppProviders } from "@/AppProviders"
import { FakeBackend } from "@/test/FakeBackend"

let backend: FakeBackend
let user: ReturnType<typeof userEvent.setup>

beforeEach(() => {
  backend = new FakeBackend()
  user = userEvent.setup()
})

/** IN is 11 V with 10k and 1k, so R1 has 10 mW and R2 has 1 mW. */
async function open() {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={["/projects/p1/simulation"]}>
        <App />
      </MemoryRouter>
    </AppProviders>
  )
  await screen.findByText("0 of 2 parts have limits")
  await user.click(screen.getByRole("button", { name: /^Limits/ }))
}

const button = (name: string | RegExp) => screen.getByRole("button", { name })
const section = () => screen.getByRole("region", { name: "Limits" })
const status = () => screen.getByRole("button", { name: /^Measurement/ })

async function type(label: string, text: string) {
  await user.type(screen.getByRole("textbox", { name: label }), text)
}

async function startFor(part: string) {
  await user.click(screen.getByRole("combobox", { name: "Add limits" }))
  await user.click(await screen.findByRole("option", { name: part }))
  await screen.findByRole("dialog", { name: "New limits" })
}

/** For R1, of which it is too little, unless it is for the case. */
async function addLimits(watts: string, of = "Air (TA)") {
  await startFor("R1 · 10k")
  await type("Name", "Metal film")
  await type("Datasheet", "Vishay MRS25")
  await type("Max in W of Power", watts)
  await user.click(screen.getByRole("combobox", { name: /^Temperature of/ }))
  await user.click(await screen.findByRole("option", { name: of }))
  await type("Power up to, in °C", "70")
  await type("No power left at, in °C", "155")
  await user.click(button("Set"))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
}

test("a part with too much is listed, and the measurement stays valid", async () => {
  await open()
  expect(section()).toHaveTextContent("Not checked: R1, R2")

  await addLimits("5 mW")

  expect(await screen.findByText("1 exceeded")).toBeVisible()
  expect(section()).toHaveTextContent("R1: power 10 mW, 5 mW allowed")
  expect(section()).toHaveTextContent("Not checked: R2")
  expect(status()).toHaveTextContent("Valid")
})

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

test("a graph marks where it is too much, also when no channel shows it", async () => {
  await open()
  // Over 5 mW from 8 V on.
  await addLimits("5 mW")
  await user.click(screen.getByRole("switch", { name: "Sweep" }))
  await screen.findByText("11 simulations")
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
