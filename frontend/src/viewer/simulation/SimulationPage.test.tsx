import {
  act,
  cleanup,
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
import { voltagesOf } from "@/viewer/simulation/SourcesSection"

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
const panel = () => screen.getByRole("complementary", { name: "Simulation" })
const status = () =>
  screen
    .getByRole("button", { name: /^Measurement/ })
    .getAttribute("aria-label")
    ?.replace("Measurement: ", "")
const button = (name: string) => screen.getByRole("button", { name })

async function change(label: string, value: string) {
  const field = screen.getByRole("textbox", { name: label })
  await user.clear(field)
  await user.type(field, `${value}{Enter}`)
}

test("it measures by itself, and the readings are in the drawing as far as somebody wants", async () => {
  await openMeasured()
  expect(status()).toBe("Valid")

  await user.click(button("View"))
  expect(
    await screen.findByRole("checkbox", { name: "Powers" })
  ).not.toBeChecked()
  await user.click(screen.getByRole("checkbox", { name: "Voltages" }))
  expect(isDrawn("1 V")).toBe(false)
})

test("a reading stays readable and no larger, and what has no room comes when somebody looks closer", async () => {
  await openMeasured()
  const sizeOnScreen = async (text: string) =>
    Number((await drawn(text)).getAttribute("font-size")) * scale()
  const scale = () =>
    Number(
      screen
        .getByTestId("view")
        .getAttribute("transform")!
        .match(/scale\((.*)\)/)![1]
    )
  expect(await sizeOnScreen("1 V")).toBeCloseTo(13)
  expect(isDrawn("fits closer")).toBe(false)

  await user.click(button("Zoom in"))
  await user.click(button("Zoom in"))

  expect(await sizeOnScreen("1 V")).toBeCloseTo(13)
  expect(await sizeOnScreen("fits closer")).toBeCloseTo(13)
})

test("pointing at a wire tells about that stretch of it, and lights up nothing else", async () => {
  await openMeasured()
  const wire = () => drawing().querySelector("[data-wire] path")!
  const card = () => screen.queryByRole("dialog", { name: "OUT" })
  expect(wire()).not.toHaveAttribute("stroke", "var(--selection)")

  await user.hover(wire())

  await waitFor(() => expect(card()).toHaveTextContent("Voltage1 VCurrent1 mA"))
  expect(wire()).toHaveAttribute("stroke", "var(--selection)")
  expect(within(drawing()).getByText("R1 10k").closest("[opacity]")).toBeNull()

  await user.hover(panel())
  await waitFor(() => expect(card()).toBeNull())
})

test("a setting is measured at once and not saved, until Save", async () => {
  await openMeasured()

  await change("Voltage of IN", "22")
  await drawn("2 V")
  await user.click(await drawn("R1 10k"))
  await change("Value of R1", "21k")
  await drawn("R1 21k")
  await drawn("1 V")
  expect(screen.getByLabelText("Voltage of IN")).toHaveAttribute(
    "title",
    "Not saved"
  )
  expect(backend.changes).toEqual([])

  await user.click(button("Save"))
  await waitFor(() => expect(button("Save")).toBeDisabled())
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

  await user.click(button("Put 0 V on IN"))
  await drawn("0 V")
  expect(status()).toBe("Valid")
})

test("a wrong answer of the simulator gives no numbers, and can be measured again", async () => {
  backend.simulatorProblem = "It does not add up."
  await open()

  await waitFor(() => expect(status()).toBe("Invalid"))
  expect(isDrawn("1 V")).toBe(false)

  backend.simulatorProblem = null
  await user.click(screen.getByRole("button", { name: /^Measurement/ }))
  const told = await screen.findByRole("dialog")
  expect(within(told).getByText("It does not add up.")).toBeVisible()
  await user.click(within(told).getByRole("button", { name: "Measure again" }))
  await drawn("1 V")
})

test("what is not possible says why and stops Save, and the rest goes on", async () => {
  await openMeasured()
  await change("Temperature", "999")
  await change("Voltage of IN", "22")

  await drawn("2 V")
  expect(await screen.findByText("That is too hot.")).toBeInTheDocument()
  await user.click(button("Save"))
  const asked = within(await screen.findByRole("dialog"))
  expect(asked.getByText("That is too hot.")).toBeInTheDocument()
  expect(backend.changes).toEqual([])

  await user.click(asked.getByRole("button", { name: "Discard" }))
  expect(screen.getByRole("textbox", { name: "Temperature" })).toHaveValue("25")
  await user.click(button("Save"))
  await waitFor(() => expect(button("Save")).toBeDisabled())
  expect(backend.changes).toHaveLength(1)
})

test("a trimmer counts once it is let go", async () => {
  await openMeasured()
  const slider = screen.getByLabelText("Turn RV1")

  fireEvent.change(slider, { target: { value: "60.04" } })
  fireEvent.change(slider, { target: { value: "35.04" } })
  expect(screen.getByLabelText("Position of RV1")).toHaveValue("80")
  fireEvent.pointerUp(slider)

  expect(screen.getByLabelText("Position of RV1")).toHaveValue("35")
  await waitFor(() => expect(backend.measurements).toHaveLength(2))
})

test("an old version is measured as it was, and cannot be changed", async () => {
  await openMeasured()
  await change("Voltage of IN", "22")
  await drawn("2 V")
  act(() => backend.setR1("43k"))
  await drawn("0.5 V")

  await user.click(button("History"))
  await user.click(screen.getByRole("button", { name: /Draw it/ }))

  await drawn("1 V")
  expect(screen.getByLabelText("Voltage of IN")).toHaveAttribute("readonly")
  expect(button("Undo")).toBeDisabled()

  // What was not saved waits where it was made.
  await user.click(button("Back to current"))
  await drawn("0.5 V")
})

test("pointing at a part tells about it and lights up what it is connected to, as long as the mouse is there", async () => {
  await openMeasured()
  const faded = (text: string) =>
    within(drawing()).getByText(text).closest("[opacity]") !== null
  const card = () => screen.queryByRole("dialog", { name: "R1" })

  await user.hover(await drawn("R1 10k"))
  expect(card()).toHaveTextContent("Current1 mA")
  expect(faded("R2 1k")).toBe(true)
  expect(faded("R1 10k")).toBe(false)
  expect(faded("1 V")).toBe(false)

  await user.hover(panel())
  expect(card()).toBeNull()
  expect(faded("R2 1k")).toBe(false)
})

test("a click puts a probe on a part that stays, with its value to change, until it is closed", async () => {
  await openMeasured()
  const probe = (name: string) =>
    screen.queryByRole("region", { name: `Probe on ${name}` })

  await user.click(await drawn("R1 10k"))
  await user.click(drawing().querySelector("[data-wire] path")!)
  await user.hover(panel())
  expect(probe("R1")).toHaveTextContent("Current1 mA")
  expect(probe("OUT")).toHaveTextContent("Voltage1 V")

  await change("Value of R1", "21k")
  await waitFor(() => expect(probe("R1")).toHaveTextContent("Current500 µA"))
  expect(probe("OUT")).toHaveTextContent("Voltage500 mV")

  // Also after coming back.
  cleanup()
  await open()
  await waitFor(() => expect(probe("R1")).toHaveTextContent("Current500 µA"))

  await user.click(button("Close R1"))
  expect(probe("R1")).toBeNull()
  await user.click(drawing().querySelector("[data-wire] path")!)
  expect(probe("OUT")).toBeNull()
})

test("a probe is put elsewhere by its bar", async () => {
  await openMeasured()
  await user.click(await drawn("R1 10k"))
  const probe = screen.getByRole("region", { name: "Probe on R1" })
  const before = parseFloat(probe.style.left)
  const bar = within(probe).getByText("R1").parentElement!

  fireEvent.pointerDown(bar, { clientX: 100, clientY: 100 })
  fireEvent.pointerMove(bar, { clientX: 140, clientY: 90 })
  fireEvent.pointerUp(bar)
  fireEvent.pointerMove(bar, { clientX: 400, clientY: 400 })

  expect(parseFloat(probe.style.left) - before).toBeCloseTo(40)
})

test("a closed section says in short what it is set to, and an open one does not", async () => {
  await openMeasured()
  const sources = within(panel()).getByRole("region", { name: "DC sources" })
  const heading = within(sources).getAllByRole("button")[0]
  expect(heading.textContent).not.toContain("11 V")
  await user.click(heading)
  expect(heading.textContent).toContain("11 V")
  expect(voltagesOf([12, -12])).toBe("±12 V")
  expect(voltagesOf([5, 3.3])).toBe("5 V, 3.3 V")
})
