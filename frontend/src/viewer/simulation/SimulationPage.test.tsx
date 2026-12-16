import {
  act,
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

async function open() {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={["/projects/p1/simulation"]}>
        <App />
      </MemoryRouter>
    </AppProviders>
  )
  await screen.findByRole("group", { name: "Simulation" })
}

/** IN is 11 V and R2 is 1k, so with 10k for R1 there is 1 V on OUT. */
async function openMeasured() {
  await open()
  await drawn("1 V")
}

const drawing = () => screen.getByRole("group", { name: "Simulation" })
const drawn = (text: string) => within(drawing()).findByText(text)
const isDrawn = (text: string) => within(drawing()).queryByText(text) !== null
const panel = () => screen.getByRole("complementary", { name: "Readings" })
const inPanel = (text: string) => within(panel()).queryAllByText(text).length
const status = () =>
  screen.getByRole("button", { name: /^Measurement/ }).textContent
const button = (name: string) => screen.getByRole("button", { name })

async function change(label: string, value: string) {
  const field = screen.getByLabelText(label)
  await user.clear(field)
  await user.type(field, `${value}{Enter}`)
}

test("it measures by itself, and shows the readings in the drawing and beside it", async () => {
  await openMeasured()

  expect(status()).toBe("Valid")
  expect(inPanel("1 V")).toBe(1)
  expect(inPanel("11 mW")).toBe(1)

  await user.click(button("Voltage"))
  expect(isDrawn("1 V")).toBe(false)
  expect(inPanel("1 V")).toBe(1)
})

test("a setting is saved as a version, and measured again", async () => {
  await openMeasured()

  await change("Voltage of IN", "22")

  await drawn("2 V")
  expect(backend.changes).toEqual([
    {
      path: "edits",
      body: {
        version: 1,
        summary: "Put 22 V on IN",
        edits: [{ type: "set_source", net: "IN", volts: 22 }],
      },
    },
  ])
})

test("what is no number is not sent", async () => {
  await openMeasured()

  await change("Voltage of IN", "much")

  expect(screen.getByLabelText("Voltage of IN")).toBeInvalid()
  expect(backend.changes).toEqual([])
})

test("no old number is shown while a newer one is on its way", async () => {
  await openMeasured()
  backend.holdMeasurements()

  act(() => backend.setR1("4k"))
  await drawn("R1 4k")

  expect(status()).toBe("Measuring")
  expect(isDrawn("1 V")).toBe(false)
  expect(inPanel("1 V")).toBe(0)

  await waitFor(() => expect(backend.measurements).toHaveLength(2))
  act(() => backend.letGo())
  await drawn("2.2 V")
  expect(status()).toBe("Valid")
})

test("an answer that comes after a newer one is ignored", async () => {
  backend.holdMeasurements()
  await open()
  await waitFor(() => expect(backend.measurements).toHaveLength(1))
  act(() => backend.setR1("4k"))
  await waitFor(() => expect(backend.measurements).toHaveLength(2))

  // The first one waits longer than the second.
  const first = backend.takeHeld()
  act(() => backend.letGo())
  await drawn("2.2 V")
  await act(async () => first())

  expect(isDrawn("2.2 V")).toBe(true)
  expect(isDrawn("1 V")).toBe(false)
})

test("what is missing is said instead of a number, with a way to solve it", async () => {
  await openMeasured()

  act(() => backend.removeSource())

  await waitFor(() => expect(status()).toBe("Not measured"))
  expect(within(panel()).getByText("IN needs a source.")).toBeInTheDocument()
  expect(isDrawn("1 V")).toBe(false)
  expect(inPanel("1 V")).toBe(0)

  await user.click(button("Put 0 V on IN"))
  await drawn("0 V")
  expect(status()).toBe("Valid")
})

test("a wrong answer of the simulator gives no numbers, and can be measured again", async () => {
  backend.simulatorProblem = "It does not add up."
  await open()

  await within(panel()).findByText("It does not add up.")
  expect(status()).toBe("Invalid")
  expect(isDrawn("1 V")).toBe(false)

  backend.simulatorProblem = null
  await user.click(screen.getByRole("button", { name: /^Measurement/ }))
  await user.click(await screen.findByRole("button", { name: "Measure again" }))
  await drawn("1 V")
})

test("what is tried is measured and not saved, until it is kept", async () => {
  await openMeasured()
  await user.click(button("Try"))

  await change("Voltage of IN", "22")
  await drawn("2 V")
  await user.click(await drawn("R1 10k"))
  await change("Value of R1", "21k")
  await drawn("R1 21k")
  await drawn("1 V")

  const bar = within(screen.getByRole("status", { name: "Not saved" }))
  expect(bar.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
    "IN 22 V",
    "R1 21k",
  ])
  expect(screen.getByLabelText("Value of R1")).toHaveValue("21k")
  expect(screen.getByLabelText("Value of R1")).toHaveAttribute(
    "title",
    "Tried, not saved"
  )
  expect(backend.changes).toEqual([])

  await user.click(button("Keep"))
  await waitFor(() =>
    expect(screen.queryByText("Not saved")).not.toBeInTheDocument()
  )
  expect(backend.changes).toEqual([
    {
      path: "edits",
      body: {
        version: 1,
        summary: "Put 22 V on IN, set R1 to 21k",
        edits: [
          { type: "set_source", net: "IN", volts: 22 },
          { type: "set_value", reference: "R1", value: "21k" },
        ],
      },
    },
  ])
  await drawn("1 V")
  expect(isDrawn("R1 21k")).toBe(true)
})

test("undo takes back the last thing that was tried, and discard everything", async () => {
  await openMeasured()
  await user.click(button("Try"))
  expect(button("Undo")).toBeDisabled()
  await change("Voltage of IN", "22")
  await drawn("2 V")
  await change("Voltage of IN", "33")
  await drawn("3 V")

  await user.click(button("Undo"))
  await drawn("2 V")
  expect(screen.getByLabelText("Voltage of IN")).toHaveValue("22")

  await user.click(button("Discard"))
  await drawn("1 V")
  expect(screen.queryByText("Not saved")).not.toBeInTheDocument()
  expect(backend.changes).toEqual([])
})

test("what cannot be tried is refused, and the rest stays", async () => {
  await openMeasured()
  await user.click(button("Try"))
  await change("Voltage of IN", "22")
  await drawn("2 V")
  backend.refusal = "That is too hot."

  await change("Temperature", "999")

  expect(await screen.findByRole("alert")).toHaveTextContent("That is too hot.")
  expect(isDrawn("2 V")).toBe(true)
  expect(screen.getByText("IN 22 V")).toBeInTheDocument()
  expect(screen.queryByText("999 °C")).not.toBeInTheDocument()
})

test("a trimmer counts once it is let go", async () => {
  await openMeasured()
  const slider = screen.getByLabelText("Turn RV1")

  fireEvent.change(slider, { target: { value: "60.04" } })
  fireEvent.change(slider, { target: { value: "35.04" } })
  expect(backend.changes).toEqual([])
  fireEvent.pointerUp(slider)

  await waitFor(() =>
    expect(screen.getByLabelText("Position of RV1")).toHaveValue("35")
  )
  expect(backend.changes).toHaveLength(1)
})

test("an old version is measured as it was, and cannot be changed", async () => {
  await openMeasured()
  await user.click(button("Try"))
  await change("Voltage of IN", "22")
  await drawn("2 V")
  act(() => backend.setR1("43k"))
  await drawn("0.5 V")

  await user.click(screen.getByRole("button", { name: /Draw it/ }))

  await drawn("1 V")
  expect(screen.getByLabelText("Voltage of IN")).toHaveAttribute("readonly")
  expect(button("Try")).toBeDisabled()
  expect(screen.queryByText("Not saved")).not.toBeInTheDocument()
})
