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

import type { Schemas } from "@/api/client"
import { App } from "@/App"
import { AppProviders } from "@/AppProviders"
import { FakeBackend } from "@/test/FakeBackend"

let backend: FakeBackend
let user: ReturnType<typeof userEvent.setup>

beforeEach(() => {
  backend = new FakeBackend()
  user = userEvent.setup()
})

const button = (name: string | RegExp) => screen.getByRole("button", { name })
const section = (name: string) =>
  within(screen.getByRole("region", { name, hidden: false }))

async function choose(menu: RegExp | string, option: string) {
  await user.click(screen.getByRole("combobox", { name: menu }))
  await user.click(await screen.findByRole("option", { name: option }))
}

async function fill(name: string, text: string) {
  const field = screen.getByRole("textbox", { name })
  await user.clear(field)
  await user.type(field, `${text}{Enter}`)
}

async function open() {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={["/projects/p1/simulation"]}>
        <App />
      </MemoryRouter>
    </AppProviders>
  )
  await screen.findByRole("combobox", { name: /^Analysis/ })
  await choose(/^Analysis/, "Transient")
  await screen.findByRole("region", { name: "Signals" })
}

async function openWithSignal() {
  await open()
  await choose("Add a signal", "IN")
  await screen.findByRole("group", { name: "CH2" })
}

async function run() {
  await waitFor(() => expect(button("Run")).toBeEnabled())
  await user.click(button("Run"))
  await screen.findByRole("button", { name: /^Measurement: / })
  // Then all of it is in sight, and not only what is around the trigger.
  await user.click(button("Fit"))
}

async function sweep(parameter: string) {
  await user.click(screen.getByRole("switch", { name: "Sweep" }))
  await choose(/^Sweep parameter/, parameter)
}

/** The last measurement over the time that was asked for, as it was set. */
const lastSettings = () => {
  const edits = backend.measurements.at(-1)!.changes.map(({ edit }) => edit)
  const edit = edits.find(({ type }) => type === "set_transient")
  return (edit as { transient: Schemas["TransientData"] }).transient
}

/** The chart is 800 wide with one axis, so the curves are from 68 to 780. */
const pointAtScreen = (part: number) =>
  fireEvent.pointerMove(screen.getByRole("group", { name: "Transient" }), {
    clientX: 68 + part * 712,
    clientY: 100,
  })

/**
 * At a part of the 3 ms, with all of it in sight: 400 µs for a division, and the trigger of 1 ms on the line before the
 * middle.
 */
const pointAt = (part: number) => pointAtScreen((3 * part + 0.6) / 4)

test("it can be measured once a source has a signal", async () => {
  await open()
  expect(button("Run")).toBeDisabled()
  expect(screen.getByText("No source has a signal yet.")).toBeVisible()

  await choose("Add a signal", "IN")
  await run()

  expect(lastSettings().signals).toHaveLength(1)
  expect(button("Measurement: Valid")).toBeVisible()
  // The sources say it too, as that is where its direct voltage is.
  expect(
    section("DC sources").getByText("From t = 0: Sine, 10 V to 12 V")
  ).toBeVisible()
})

test("a short peak is in sight and can be read at its own time", async () => {
  await openWithSignal()
  await run()

  pointAt(2.05 / 3)
  const table = screen.getByRole("tooltip")
  // It goes up at 1 ms: that is the trigger.
  expect(table).toHaveTextContent("Time +1.05 ms (2.05 ms)")
  expect(table).toHaveTextContent("IN20 V")
})

test("several sources have a signal at the same time, each with its own", async () => {
  await openWithSignal()
  await choose("Add a signal", "I1")
  await choose(/^Signal on IN/, "Square")
  await screen.findByRole("textbox", { name: "Duty cycle of IN" })
  await fill("High of IN", "5")
  await fill("Rise of IN", "200n")
  await fill("Frequency of I1", "20k")
  await run()

  expect(lastSettings().signals).toMatchObject([
    {
      subject: "IN",
      waveform: { type: "square", high: 5, rise: 2e-7, fall: 2e-7 },
    },
    { subject: "I1", waveform: { type: "sine", hertz: 20000 } },
  ])

  await user.click(button("Remove the signal on I1"))
  await waitFor(() =>
    expect(
      screen.queryByRole("textbox", { name: "Frequency of I1" })
    ).toBeNull()
  )
})

test("an edge that is too short to see is told and not drawn longer", async () => {
  await openWithSignal()

  expect(
    await screen.findByText(
      "To scale: an edge of 1 µs is too short to see here."
    )
  ).toBeVisible()
})

test("stop and max step fit the signals by themselves until somebody fills them in", async () => {
  await openWithSignal()
  const stop = screen.getByRole("textbox", { name: "Stop" })
  expect(stop).toHaveValue("")
  await waitFor(() =>
    expect(stop).toHaveAttribute("placeholder", "Auto · 3 ms")
  )
  expect(screen.getByText("3,000 steps or more")).toBeVisible()

  await fill("Stop", "5m")
  expect(stop).toHaveValue("5 ms")
  expect(await screen.findByText("5,000 steps or more")).toBeVisible()

  await user.click(button("Stop by itself"))
  expect(stop).toHaveValue("")
})

test("without the accuracy check that is told where the result is", async () => {
  await openWithSignal()
  await user.click(button("Advanced"))
  await user.click(screen.getByRole("switch", { name: "Accuracy check" }))
  expect(screen.getByText("Off: no error is known")).toBeVisible()
  await run()

  expect(button("Measurement: Accuracy not checked")).toBeVisible()
  expect(screen.getByRole("list", { name: "Notes" })).toHaveTextContent(
    "The accuracy check is off, so nothing is known of the error."
  )
})

test("every trace is read at its own times", async () => {
  await openWithSignal()
  await sweep("Temperature")
  await fill("Sweep to", "50")
  await fill("Sweep step", "50")
  await run()

  // The second trace has a point every 20 µs.
  pointAt(0.5 / 3)
  const table = screen.getByRole("tooltip")
  expect(table).toHaveTextContent("0 °C")
  expect(table).toHaveTextContent("50 °C")
  expect(table).toHaveTextContent("1 V")
})

test("one trace that fails leaves the others, and says why", async () => {
  backend.failedTraces = [1]
  await openWithSignal()
  await sweep("Temperature")
  await run()

  expect(button("Measurement: 1 of 4 failed")).toBeVisible()
  expect(screen.getByRole("list", { name: "Notes" })).toHaveTextContent(
    "25 °C: It does not add up."
  )
})

test("other settings make the curves old", async () => {
  await openWithSignal()
  await run()
  await fill("Amplitude of IN", "2")

  expect(
    await screen.findByText(
      "The circuit or the settings changed. Run it again to read the curves."
    )
  ).toBeVisible()
})

const asked = () =>
  backend.measurements.filter(({ changes }) =>
    changes.some(({ edit }) => edit.type === "set_transient")
  ).length

test("another channel is measured by itself", async () => {
  await openWithSignal()
  await run()
  const before = asked()
  await user.click(button("Add a channel"))

  await waitFor(() => expect(asked()).toBeGreaterThan(before))
  await waitFor(() => expect(button("Run")).toBeEnabled())
})

async function addCurrent() {
  await user.click(button("Add a channel"))
  await choose(/^Reading of CH3/, "I(R1)")
}

test("a channel that comes back after another run is measured again", async () => {
  await openWithSignal()
  await run()
  await addCurrent()
  await waitFor(() => expect(button("Run")).toBeEnabled())
  await screen.findByRole("button", { name: "Measurement: Valid" })
  await user.click(button("Remove CH3"))
  await fill("Amplitude of IN", "2")
  await screen.findByText(/The circuit or the settings changed/)
  await run()
  await screen.findByRole("button", { name: "Measurement: Valid" })
  const before = asked()

  await addCurrent()
  await waitFor(() => expect(asked()).toBeGreaterThan(before))
  expect(
    await screen.findByRole("button", { name: "Measurement: Valid" })
  ).toBeVisible()
})

test("a result is not called valid as long as a channel is not in it, and that is asked for once", async () => {
  await openWithSignal()
  await run()
  const before = asked()
  backend.analysisProblem = "The simulator is busy."
  await addCurrent()

  expect(
    await screen.findByRole("button", { name: "Measurement: Incomplete" })
  ).toBeVisible()
  expect(await screen.findByText("The simulator is busy.")).toBeVisible()
  expect(asked()).toBe(before + 1)
})

/** The parts that were asked for, with every step. */
const windows = () =>
  backend.measurements.flatMap((request) =>
    "window" in request && request.window
      ? [request.window as Schemas["TransientWindow"]]
      : []
  )

const settled = () => new Promise((resolve) => setTimeout(resolve, 400))

test("zooming in measures again only when there are too few points", async () => {
  await openWithSignal()
  await run()
  await settled()
  expect(windows()).toHaveLength(0)

  // Two times: to a little more than half of it, where hardly more can come.
  await user.click(button("Zoom in"))
  await settled()
  const once = windows().length

  await user.click(button("Zoom in"))
  await user.click(button("Zoom in"))
  await settled()
  expect(windows().length).toBe(once + 1)
  const part = windows().at(-1)!
  expect(part.from).toBeGreaterThan(0)
  expect(part.to).toBeLessThan(0.003)
  await waitFor(() =>
    expect(screen.queryByText("Getting every step of this part")).toBeNull()
  )

  // That has every step, so there is nothing more to get.
  await user.click(button("Zoom in"))
  await user.click(button("Zoom in"))
  await settled()
  expect(windows().length).toBe(once + 1)
})

const readText = (blob: Blob) =>
  new Promise<string>((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.readAsText(blob)
  })

test("a file with values has every step, and not the summary", async () => {
  let written = ""
  // jsdom has no files.
  URL.createObjectURL = (blob) => {
    void readText(blob as Blob).then((text) => (written = text))
    return "#"
  }
  URL.revokeObjectURL = () => {}
  await openWithSignal()
  await run()
  await user.click(button("Export"))
  await user.click(
    await screen.findByRole("menuitem", { name: "Values (CSV)" })
  )

  await waitFor(() => expect(written).not.toBe(""))
  expect(windows()).toMatchObject([{ from: 0, to: 0.003, isComplete: true }])
  // Every µs of 3 ms, with the heading and the end.
  expect(written.split("\r\n")).toHaveLength(3001 + 2)
})

test("a field of a signal that the traces set says so, and keeps its value", async () => {
  await openWithSignal()
  await sweep("IN · Amplitude")
  const signals = section("Signals")
  expect(await signals.findByText("By sweep")).toBeVisible()
  await run()
  expect(lastSettings()).toMatchObject({
    signals: [{ waveform: { amplitude: 1 } }],
    traces: { kind: "signalVoltage", subject: "IN" },
  })

  await user.click(screen.getByRole("switch", { name: "Sweep" }))
  await waitFor(() => expect(signals.queryByText("By sweep")).toBeNull())
  expect(screen.getByRole("textbox", { name: "Amplitude of IN" })).toHaveValue(
    "1 V"
  )
})

test("a sweep of a source with a signal tells that the signal stays", async () => {
  await openWithSignal()
  await sweep("IN · Voltage")

  expect(
    await section("Sweep").findByText(
      /^This changes IN before t = 0 only: its signal stays as it is/
    )
  ).toBeVisible()
})

test("without a parameter the sweep only shows its switch", async () => {
  await openWithSignal()
  const parameter = () =>
    screen.queryByRole("combobox", { name: /^Sweep parameter/ })
  expect(parameter()).toBeNull()

  await sweep("Temperature")
  expect(parameter()).toBeVisible()

  await user.click(screen.getByRole("switch", { name: "Sweep" }))
  await waitFor(() => expect(parameter()).toBeNull())
  await user.click(screen.getByRole("switch", { name: "Sweep" }))
  expect(
    await screen.findByRole("combobox", { name: /^Sweep parameter/ })
  ).toHaveTextContent("Temperature")
})

test("rise and fall are one setting until somebody takes them apart", async () => {
  await openWithSignal()
  await choose(/^Signal on IN/, "Square")
  const value = (name: string) => screen.getByRole("textbox", { name })
  await waitFor(() => expect(value("Rise of IN")).toHaveValue("1 µs"))

  await fill("Rise of IN", "200n")
  expect(value("Fall of IN")).toHaveValue("200 ns")

  const link = button("Rise and fall of IN are the same")
  await user.click(link)
  await fill("Fall of IN", "300n")
  expect(value("Rise of IN")).toHaveValue("200 ns")
  expect(link).toHaveAttribute("aria-pressed", "false")

  await user.click(link)
  expect(value("Fall of IN")).toHaveValue("200 ns")
})

test("the status says valid, and explains what is known of the error", async () => {
  await openWithSignal()
  await run()
  await user.click(button("Measurement: Valid"))

  const about = await screen.findByRole("dialog", { name: "Valid" })
  expect(about).toHaveTextContent("How far the calculation can be off")
  expect(about).toHaveTextContent("OUT±15 mV")
})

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
    screen.queryByText("The circuit or the settings changed", { exact: false })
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
