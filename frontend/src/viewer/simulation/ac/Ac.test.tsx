import {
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
})

async function openPage() {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={["/projects/p1/simulation"]}>
        <App />
      </MemoryRouter>
    </AppProviders>
  )
  await screen.findByRole("combobox", { name: /^Analysis/ })
}

const button = (name: string | RegExp) => screen.getByRole("button", { name })
const chart = () => screen.getByRole("group", { name: "Frequency response" })
const channel = (name: string) => screen.getByRole("group", { name })

async function choose(menu: RegExp, option: string) {
  await user.click(screen.getByRole("combobox", { name: menu }))
  await user.click(await screen.findByRole("option", { name: option }))
}

async function sweep(parameter: string) {
  await user.click(screen.getByRole("switch", { name: "Sweep" }))
  await choose(/^Sweep parameter/, parameter)
}

/** With the signal on IN, that nobody chose before. */
async function open() {
  await openPage()
  await choose(/^Analysis/, "Frequency response (AC)")
  await choose(/^Source of the signal/, "IN")
  await screen.findByRole("group", { name: "CH2" })
}

async function run() {
  await user.click(button("Run"))
  await screen.findByRole("button", { name: "Measurement: Valid" })
}

/** The chart is 800 wide with two axes, so the curves are from 68 to 732. */
const pointAt = (part: number) =>
  fireEvent.pointerMove(chart(), { clientX: 68 + part * 664, clientY: 100 })

test("nothing is measured until somebody chooses where the signal comes in", async () => {
  await openPage()
  await choose(/^Analysis/, "Frequency response (AC)")

  expect(
    await screen.findAllByText(
      "Choose where the signal comes in. There are IN."
    )
  ).not.toHaveLength(0)
  expect(button("Run")).toBeDisabled()

  await choose(/^Source of the signal/, "IN")
  await waitFor(() => expect(button("Run")).toBeEnabled())
  expect(screen.getByText("41 frequencies, 10 per decade")).toBeVisible()
})

test("the gain and the phase are read at a frequency, with round numbers", async () => {
  await open()
  await run()

  // Half of four decades from 10 Hz.
  pointAt(0.5)
  const table = screen.getByRole("tooltip")
  expect(table).toHaveTextContent("Frequency 1 kHz")
  expect(table).toHaveTextContent("Gain OUT / IN-3.0103 dB")
  expect(table).toHaveTextContent("Phase OUT / IN-45 °")

  pointAt(0.525)
  expect(screen.getByRole("tooltip")).toHaveTextContent("Frequency 1.2589 kHz")
  expect(screen.getByRole("button", { name: "Axis Gain" })).toBeVisible()
  expect(screen.getByRole("button", { name: "Axis Phase" })).toBeVisible()
})

test("a third unit waits until an axis is free, and then comes by itself", async () => {
  await open()
  await run()
  backend.measurements.length = 0
  await user.click(button("Add a channel"))
  await choose(/^Quantity of CH3/, "Group delay")

  expect(within(channel("CH3")).getByRole("status")).toHaveTextContent(
    "Hidden for now: both axes are in use, for gain and phase."
  )
  pointAt(0.5)
  expect(screen.getByRole("tooltip")).not.toHaveTextContent("Group delay")

  await user.click(button("Hide CH2"))
  expect(within(channel("CH3")).queryByRole("status")).toBeNull()
  pointAt(0.5)
  expect(screen.getByRole("tooltip")).toHaveTextContent(
    "Group delay OUT / IN79.577 µs"
  )
  // Every quantity of a ratio comes with the first measurement.
  expect(
    backend.measurements.filter((request) => "cutoff" in request)
  ).toHaveLength(0)
})

test("the direct voltage of the source and the signal on top of it are told apart", async () => {
  await open()

  const signal = within(screen.getByRole("region", { name: "AC signal" }))
  const sources = within(screen.getByRole("region", { name: "DC sources" }))
  expect(signal.getByText("On top of the 11 V DC of IN.")).toBeVisible()
  expect(sources.getByText("+ 1 V AC, see AC signal")).toBeVisible()

  const field = signal.getByRole("textbox", { name: "AC amplitude" })
  await user.clear(field)
  await user.type(field, "0.5{Enter}")
  expect(await sources.findByText("+ 500 mV AC, see AC signal")).toBeVisible()
  expect(sources.getByLabelText("Voltage of IN")).toHaveValue("11")

  // At rest there is no signal.
  await choose(/^Analysis/, "DC operating point")
  await waitFor(() => expect(screen.queryByText(/V AC/)).toBeNull())
})

test("another ratio is measured by itself, once the circuit was", async () => {
  await open()
  await run()
  await choose(/^Reading of CH1/, "I(R1)")

  // A current divided by a voltage has no gain in dB.
  expect(
    screen.getByRole("combobox", { name: "Quantity of CH1: Magnitude" })
  ).toBeVisible()
  await waitFor(() => {
    pointAt(0.5)
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "Magnitude I(R1) / IN"
    )
  })
})

const asked = () =>
  backend.measurements.filter((request) => "cutoff" in request).length

async function addCurrent() {
  await user.click(button("Add a channel"))
  await choose(/^Reading of CH3/, "I(R1)")
}

test("a channel that comes back after another run is measured again", async () => {
  await open()
  await run()
  await addCurrent()
  await waitFor(() => expect(asked()).toBe(2))
  await user.click(button("Remove CH3"))
  const field = screen.getByRole("textbox", { name: "Voltage of IN" })
  await user.clear(field)
  await user.type(field, "5{Enter}")
  await screen.findByText(/The circuit or the settings changed/)
  await waitFor(() => expect(button("Run")).toBeEnabled())
  await run()
  expect(asked()).toBe(3)

  await addCurrent()
  await waitFor(() => expect(asked()).toBe(4))
  expect(
    await screen.findByRole("button", { name: "Measurement: Valid" })
  ).toBeVisible()
})

test("a result is not called valid as long as a channel is not in it, and that is asked for once", async () => {
  await open()
  await run()
  backend.analysisProblem = "The simulator is busy."
  await addCurrent()

  expect(
    await screen.findByRole("button", { name: "Measurement: Incomplete" })
  ).toBeVisible()
  expect(await screen.findByText("The simulator is busy.")).toBeVisible()
  expect(asked()).toBe(2)

  backend.analysisProblem = null
  await run()
  expect(asked()).toBe(3)
})

test("a change of the circuit makes the curves old, and they are not measured again by themselves", async () => {
  await open()
  await run()
  const before = asked()

  const field = screen.getByRole("textbox", { name: "Highest frequency" })
  await user.clear(field)
  await user.type(field, "1000000{Enter}")

  expect(
    await screen.findByText(/The circuit or the settings changed/)
  ).toBeVisible()
  expect(asked()).toBe(before)
})

test("a trace that failed is told, with the others still there", async () => {
  backend.failedTraces = [1]
  await open()
  await sweep("Temperature")
  await screen.findByText(
    "41 frequencies × 4 traces = 164 points, 10 per decade"
  )
  await user.click(button("Run"))

  await screen.findByRole("button", { name: "Measurement: 1 of 4 failed" })
  expect(screen.getByRole("list", { name: "Notes" })).toHaveTextContent(
    "25 °C: It does not add up."
  )
  pointAt(0.5)
  expect(screen.getByRole("tooltip")).toHaveTextContent("50 °C-53.01 dB-45 °")
  expect(screen.getByText("Set by the sweep")).toBeInTheDocument()
})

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
  expect(screen.getByRole("list", { name: "Notes" })).toHaveTextContent(
    "No −3 dB point below 1000 Hz."
  )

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
  expect(screen.queryByRole("list", { name: "Notes" })).toBeNull()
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

test("the settings and the channels are saved with the project, and the analysis is remembered", async () => {
  await open()
  await user.click(button("Remove CH2"))
  await user.click(button("Save"))
  await waitFor(() => expect(button("Save")).toBeDisabled())

  expect(backend.changes).toEqual([
    {
      path: "edits",
      body: {
        version: 1,
        summary:
          "Measure from 10 to 100000 Hz, choose the channels of the frequency response",
        edits: [
          {
            type: "set_ac",
            ac: expect.objectContaining({
              from: 10,
              excitation: { kind: "voltage", subject: "IN" },
            }),
          },
          {
            type: "set_ac_channels",
            channels: [{ reading: "OUT", reference: "IN", quantity: "gain" }],
          },
        ],
      },
    },
  ])

  cleanup()
  await openPage()
  expect(
    screen.getByRole("combobox", { name: "Analysis: Frequency response (AC)" })
  ).toBeVisible()
  expect(await screen.findByRole("group", { name: "CH1" })).toBeVisible()
})

test("the schematic shows the operating point that the signals are around", async () => {
  await open()
  await user.click(button("Schematic"))

  expect(
    await screen.findByText(/The DC operating point that the small signals/)
  ).toBeVisible()
})

/** Picks a curve halfway, at 1 kHz. */
async function pickHalfway() {
  for (let clientY = 14; clientY < 550; clientY += 10) {
    const at = { clientX: 68 + 0.5 * 664, clientY }
    fireEvent.pointerMove(chart(), at)
    fireEvent.pointerDown(chart(), { ...at, button: 0 })
    fireEvent.pointerUp(chart(), at)
    const show = screen.queryByRole("button", { name: "Show in schematic" })
    if (show) {
      return show
    }
  }
  throw new Error("There is no curve halfway.")
}

const drawing = async () =>
  within(await screen.findByRole("group", { name: "Simulation" }))

test("a point of the graph shows in the schematic, at exactly that frequency and trace", async () => {
  await open()
  await sweep("Temperature")
  await screen.findByText(/× 4 traces/)
  await run()
  await user.click(await pickHalfway())

  // The amplitude, and not the operating point.
  expect(await (await drawing()).findByText("0.7071 V~")).toBeVisible()
  expect((await drawing()).queryByText("1 V")).toBeNull()
  expect(screen.getByText(/^1 kHz, Temperature \d+ °C$/)).toBeVisible()
  expect(screen.getByText("AC amplitudes, with 1 V on IN")).toBeVisible()
  expect(backend.acPoints).toEqual([
    {
      // As the result has it, and not as it reads.
      hertz: 10 * 10 ** (20 / 10),
      trace: expect.any(Number),
      inputs: expect.any(String),
    },
  ])
  const [{ trace }] = backend.acPoints
  expect(screen.getByText(`1 kHz, Temperature ${trace} °C`)).toBeVisible()
  expect(backend.changes).toEqual([])

  // It is still there in the graph.
  await user.click(button("Graph"))
  expect(chart().querySelector("[data-picked]")).not.toBeNull()
  await user.click(button("Schematic"))
  await user.click(button("Back to the operating point"))
  expect(await (await drawing()).findByText("1 V")).toBeVisible()
})

test("a part and a wire tell the phase too, with a small Bode plot", async () => {
  await open()
  await run()
  await user.click(await pickHalfway())
  await user.click(await (await drawing()).findByText("R1 10k"))

  const part = screen.getByRole("region", { name: "Probe on R1" })
  expect(part).toHaveTextContent("Current707.11 µA ∠ 45 °")
  const bode = within(part).getByRole("img", {
    name: "I(R1) against Frequency",
  })
  expect(bode.querySelector("circle")).not.toBeNull()
  expect(bode.querySelector("[data-phase]")).not.toBeNull()
  expect(part).toHaveTextContent("10 HzFrequency100 kHz")

  const group = await screen.findByRole("group", {
    name: "Simulation",
  })
  await user.click(group.querySelector("[data-wire] path")!)
  const wire = screen.getByRole("region", { name: "Probe on OUT" })
  expect(wire).toHaveTextContent("Voltage707.11 mV ∠ -45 °")
  // The other way around than in the part, so it says which way.
  expect(wire).toHaveTextContent("Current707.11 µA ∠ -135 ° into R1")
  expect(within(wire).getAllByRole("img")).toHaveLength(2)

  // At rest there is no phase, and no Bode plot.
  await user.click(button("Back to the operating point"))
  await waitFor(() => expect(part).toHaveTextContent("Current1 mA"))
  expect(within(part).queryByRole("img")).toBeNull()
})

test("a point of an old result is let go", async () => {
  await open()
  await run()
  await user.click(await pickHalfway())
  await (await drawing()).findByText("0.7071 V~")

  const field = screen.getByRole("textbox", { name: "Voltage of IN" })
  await user.clear(field)
  await user.type(field, "22{Enter}")

  expect(await (await drawing()).findByText("2 V")).toBeVisible()
  expect(
    screen.getByText(/The DC operating point that the small signals/)
  ).toBeVisible()
  expect((await drawing()).queryByText("0.7071 V~")).toBeNull()
  expect(backend.acPoints).toHaveLength(1)
})
