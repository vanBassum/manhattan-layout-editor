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

let backend: FakeBackend
let user: ReturnType<typeof userEvent.setup>

beforeEach(() => {
  backend = new FakeBackend()
  user = userEvent.setup()
  localStorage.setItem("manhattan.analysis.p1", '"sweep"')
})

/** Nobody set a sweep, so it is the suggestion: IN from 0 to 10 V, with OUT as its channel. */
async function open() {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={["/projects/p1/simulation"]}>
        <App />
      </MemoryRouter>
    </AppProviders>
  )
  await screen.findByText("11 simulations")
}

const button = (name: string | RegExp) => screen.getByRole("button", { name })
const chart = () => screen.getByRole("group", { name: "Parameter sweep" })
const isValid = () =>
  screen.findByRole("button", { name: "Measurement: Valid" })
const old = /The circuit or the settings changed/

async function run() {
  await user.click(button("Run"))
  await isValid()
}

async function change(label: string, value: string) {
  const field = screen.getByRole("textbox", { name: label })
  await user.clear(field)
  await user.type(field, `${value}{Enter}`)
}

async function choose(menu: RegExp, option: string) {
  await user.click(screen.getByRole("combobox", { name: menu }))
  await user.click(await screen.findByRole("option", { name: option }))
}

/** The chart is 800 wide, with the curves from 68 to 780. */
const pointAt = (part: number) =>
  fireEvent.pointerMove(chart(), { clientX: 68 + part * 712, clientY: 100 })

test("a sweep is measured when somebody asks for it, and read at its points", async () => {
  await open()
  expect(backend.measurements).toEqual([])
  expect(screen.getByText("Run the sweep to see its curves.")).toBeVisible()

  await run()
  // Between 4 and 5 V, a bit closer to 5.
  pointAt(0.47)

  const table = screen.getByRole("tooltip")
  expect(table).toHaveTextContent("IN 5 V")
  // 1k of 11k.
  expect(table).toHaveTextContent("OUT454.5 mV")
})

test("a second parameter gives a trace for each of its values, to show and hide", async () => {
  await open()

  await choose(/^Traces parameter/, "Temperature")
  await screen.findByText("11 points × 4 traces = 44 simulations")
  expect(
    screen.getByRole("textbox", { name: "Temperature" }).closest("[inert]")
  ).not.toBeNull()
  // Over the source of x and the temperature, and not over the trimmer.
  expect(screen.getAllByText("Set by the sweep")).toHaveLength(2)
  expect(screen.getByLabelText("Position of RV1").closest("[inert]")).toBeNull()
  await run()
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent("75 °C984.1 mV")

  await user.click(button("View"))
  await user.click(await screen.findByRole("checkbox", { name: "75 °C" }))
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent("50 °C959.1 mV")
  expect(screen.getByRole("tooltip")).not.toHaveTextContent("75 °C")
})

test("the sweep and its channels are saved with the project, like any other change", async () => {
  await open()
  await change("X-axis to", "5")
  await user.click(button("Add a channel"))
  await screen.findByText("6 simulations")
  expect(backend.changes).toEqual([])

  await user.click(button("Save"))
  await waitFor(() => expect(button("Save")).toBeDisabled())

  expect(backend.changes).toEqual([
    {
      path: "edits",
      body: {
        version: 1,
        summary: "Sweep IN",
        edits: [
          {
            type: "set_sweep",
            sweep: {
              x: { kind: "voltage", subject: "IN", from: 0, to: 5, step: 1 },
              traces: null,
              channels: [
                { reading: "OUT", isAbsolute: false },
                { reading: "I(R1)", isAbsolute: false },
              ],
            },
          },
        ],
      },
    },
  ])
})

test("another channel needs no new measurement, and what it shows can be without its sign", async () => {
  await open()
  await run()

  await choose(/^Reading of CH1/, "I(R1)")
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent("I(R1)-909.1 µA")
  await user.click(button("Absolute value of CH1"))
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent("|I(R1)|909.1 µA")

  expect(backend.measurements).toHaveLength(1)
  expect(screen.queryByText(old)).toBeNull()
})

test("old curves stay to look at, but cannot be read", async () => {
  await open()
  await run()

  act(() => backend.setR1("4k"))

  expect(await screen.findByText(old)).toBeVisible()
  pointAt(0.5)
  expect(screen.queryByRole("tooltip")).toBeNull()
  expect(screen.queryByRole("button", { name: /^Measurement/ })).toBeNull()

  await run()
  expect(screen.queryByText(old)).toBeNull()
  pointAt(0.5)
  expect(screen.getByRole("tooltip")).toHaveTextContent("OUT1 V")
})

test("saving the sweep does not make its result old", async () => {
  await open()
  await change("X-axis to", "5")
  await screen.findByText("6 simulations")
  await run()

  await user.click(button("Save"))
  await waitFor(() => expect(button("Save")).toBeDisabled())

  await screen.findByText("6 simulations")
  expect(screen.queryByText(old)).toBeNull()
})

test("it says how far it is, and can be stopped", async () => {
  await open()
  backend.holdMeasurements()

  await user.click(button("Run"))
  expect(await screen.findByText("0 of 11")).toBeVisible()
  await user.click(button("Cancel"))

  expect(button("Run")).toBeEnabled()
  expect(screen.getByText("Run the sweep to see its curves.")).toBeVisible()
})

test("a point without an answer is marked, and says why", async () => {
  backend.failedPoints = [5]
  await open()
  await user.click(button("Run"))
  await screen.findByRole("button", { name: "Measurement: 1 of 11 failed" })

  expect(chart().querySelectorAll("[data-mark]")).toHaveLength(1)
  pointAt(0.5)

  const table = screen.getByRole("tooltip")
  expect(table).toHaveTextContent("OUT–")
  expect(table).toHaveTextContent("It does not add up.")
})

test("what cannot be swept says why and cannot run", async () => {
  await open()

  await change("X-axis to", "-5")

  expect(await screen.findByText("IN has to go up.")).toBeVisible()
  expect(button("Run")).toBeDisabled()
})

test("two cursors tell the difference, and stay where they were put", async () => {
  await open()
  await run()

  await user.click(button("Cursors"))
  const cursor = screen.getByRole("slider", { name: "Cursor A" })
  expect(cursor).toHaveAttribute("aria-valuetext", "3 V")
  act(() => cursor.focus())
  await user.keyboard("{ArrowLeft}")
  const table = screen.getByRole("table", { name: "Cursors" })
  expect(within(table).getByRole("row", { name: /^IN/ })).toHaveTextContent(
    "IN2 V7 V5 V"
  )
  expect(within(table).getByRole("row", { name: /^OUT/ })).toHaveTextContent(
    "OUT181.8 mV636.4 mV454.5 mV"
  )

  cleanup()
  await open()
  await run()
  expect(screen.getByRole("slider", { name: "Cursor A" })).toHaveAttribute(
    "aria-valuetext",
    "2 V"
  )
})

test("the wheel looks closer at what is under the mouse, until Fit", async () => {
  await open()
  await run()

  fireEvent.wheel(chart(), { clientX: 68, clientY: 100, deltaY: -1000 })
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent("IN 2 V")

  await user.click(button("Fit"))
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent("IN 10 V")
})

test("Ctrl+Enter runs with what is being typed", async () => {
  await open()
  const field = screen.getByRole("textbox", { name: "X-axis to" })
  await user.clear(field)
  await user.type(field, "5{Control>}{Enter}{/Control}")

  await isValid()
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent("IN 5 V")
})

test("a click on Run counts what was typed just before it", async () => {
  await open()
  const field = screen.getByRole("textbox", { name: "X-axis to" })
  await user.clear(field)
  await user.type(field, "5")

  await run()
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent("IN 5 V")
})

test("the parameters change places, with steps that are of use there", async () => {
  await open()
  expect(button("Swap x-axis and traces")).toBeDisabled()
  await choose(/^Traces parameter/, "Temperature")
  await screen.findByText(/4 traces/)

  await user.click(button("Swap x-axis and traces"))

  await screen.findByText("38 points × 11 traces = 418 simulations")
  expect(screen.getByRole("textbox", { name: "X-axis step" })).toHaveValue("2")
  expect(screen.getByText(/The swap changed the step from/)).toHaveTextContent(
    "from 25 °C to 2 °C: a curve needs more points."
  )

  // Back, with everything as it was.
  await user.click(button("Swap x-axis and traces"))
  await screen.findByText("11 points × 4 traces = 44 simulations")
  expect(screen.getByRole("textbox", { name: "Traces step" })).toHaveValue("25")
  expect(screen.queryByText(/The swap changed/)).toBeNull()
})

test("a right click on an axis sets its range and how it is spread", async () => {
  await open()
  await run()

  fireEvent.contextMenu(button("Axis IN"))
  expect(
    await screen.findByRole("button", { name: "Logarithmic" })
  ).toBeDisabled()
  await change("IN to", "4")
  await user.click(button("Fit this axis"))
  await change("IN from", "8")
  await user.keyboard("{Escape}")
  pointAt(0)
  expect(screen.getByRole("tooltip")).toHaveTextContent("IN 8 V")

  fireEvent.contextMenu(button("Axis Voltage"))
  // Once it is open it takes the focus, and that is the end of what is typed before.
  await waitFor(() =>
    expect(
      screen.getByText("Voltage", { selector: "h2" }).parentElement
    ).toContainElement(document.activeElement as HTMLElement)
  )
  await change("Voltage to", "500m")
  expect(screen.getByRole("textbox", { name: "Voltage to" })).toHaveValue(
    "500 mV"
  )
  await user.click(button("Logarithmic"))
  expect(
    screen.getByText(/have no place on a logarithmic axis/)
  ).toBeInTheDocument()
})

test("an i beside a setting tells what it is", async () => {
  await open()

  await user.click(button("Help: Step"))

  expect(await screen.findByText(/misses a peak/)).toBeInTheDocument()
})
