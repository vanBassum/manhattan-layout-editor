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
import { beforeEach, expect, test, vi } from "vitest"

import { App } from "@/App"
import { AppProviders } from "@/AppProviders"
import { instrumentKinds } from "@/bench/instruments/kinds"
import { FakeBackend } from "@/test/FakeBackend"

let backend: FakeBackend
const user = userEvent.setup()

beforeEach(() => {
  localStorage.clear()
  backend = new FakeBackend()
})

async function openBench() {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={["/projects/p1/bench"]}>
        <App />
      </MemoryRouter>
    </AppProviders>
  )
  await screen.findByRole("region", { name: "Schematic" })
}

async function add(name: string) {
  // Until the terminals are known there is nothing to connect it to.
  const button = await screen.findByRole("button", { name })
  await waitFor(() => expect(button).toBeEnabled())
  await user.click(button)
}

test("every instrument of the menu comes on the bench, as often as it is chosen, and the environment and the sweeper once", async () => {
  await openBench()

  for (const { name, onlyOne } of instrumentKinds) {
    await add(name)
    if (!onlyOne) await add(name)
  }
  for (const { name } of instrumentKinds.filter(({ onlyOne }) => onlyOne)) {
    const button = screen.getByRole("button", { name })
    await waitFor(() => expect(button).toBeDisabled())
  }

  const titles = [
    "V1 · DC Source",
    "V2 · DC Source",
    "M1 · Multimeter",
    "M2 · Multimeter",
    "P1 · Plotter",
    "P2 · Plotter",
    "S1 · Sweeper",
    "Environment",
  ]
  for (const title of titles) {
    expect(await screen.findByRole("region", { name: title })).toBeVisible()
  }
  // Each panel has a place of its own.
  const places = titles.map(
    (name) => screen.getByRole("region", { name }).parentElement!.style.cssText
  )
  expect(new Set(places).size).toBe(titles.length)
})

test("after a run, every change is measured again, keeping a voltage or a current", async () => {
  await openBench()
  await add("DC Source")
  const panel = await screen.findByRole("region", { name: "V1 · DC Source" })
  const volts = within(panel).getByRole("status", { name: "Voltage of V1" })
  const amps = within(panel).getByRole("status", { name: "Current of V1" })
  expect([volts.textContent, amps.textContent]).toEqual(["—", "—"])

  await user.click(screen.getByRole("button", { name: "Run" }))
  // 5 V over 11 kΩ.
  await waitFor(() => expect(amps).toHaveTextContent("455 µA"))
  expect(volts).toHaveTextContent("5 V")

  const voltage = within(panel).getByRole("combobox", { name: "Voltage of V1" })
  await user.clear(voltage)
  await user.type(voltage, "11{Enter}")
  await waitFor(() => expect(amps).toHaveTextContent("1 mA"))
  // Measured as it is, before it is saved.
  expect(backend.measurements.at(-1)?.changes.at(-1)?.edit).toMatchObject({
    type: "set_supply",
    value: 11,
  })

  // Keeping 2 mA, it takes 22 V over the same 11 kΩ.
  await press("Mode of V1", "Current")
  const current = await within(panel).findByRole("combobox", {
    name: "Current of V1",
  })
  await user.clear(current)
  await user.type(current, "2m{Enter}")
  await waitFor(() => expect(volts).toHaveTextContent("22 V"))
  expect(amps).toHaveTextContent("2 mA")
})

test("adjusting a source measures, also before the first run", async () => {
  await openBench()
  await add("DC Source")
  const panel = await screen.findByRole("region", { name: "V1 · DC Source" })
  expect(backend.measurements).toHaveLength(0)

  const voltage = within(panel).getByRole("combobox", { name: "Voltage of V1" })
  await user.clear(voltage)
  await user.type(voltage, "11{Enter}")

  await waitFor(() =>
    expect(
      within(panel).getByRole("status", { name: "Current of V1" })
    ).toHaveTextContent("1 mA")
  )
})

test("every press on Run measures once", async () => {
  await openBench()
  await add("DC Source")
  await screen.findByRole("region", { name: "V1 · DC Source" })
  const run = screen.getByRole("button", { name: "Run" })

  await user.click(run)
  await waitFor(() => expect(backend.measurements).toHaveLength(1))
  await screen.findByText("455 µA")
  await user.click(run)
  await waitFor(() => expect(backend.measurements).toHaveLength(2))
})

test("a source can be connected to any two terminals, and its ends swapped", async () => {
  await openBench()
  await add("DC Source")
  const panel = await screen.findByRole("region", { name: "V1 · DC Source" })
  const end = (name: string) =>
    within(panel).getByRole("combobox", { name: new RegExp(`^${name} of V1`) })
  expect(end("Positive")).toHaveValue("IN")
  expect(end("Negative")).toHaveValue("GND")

  // A terminal is text with a list, which an arrow asks for.
  await user.type(end("Negative"), "{ArrowDown}")
  // A press in the list is not a drag of the bench, though the list belongs to a panel on it.
  const bench = screen.getByLabelText("Bench", { selector: "div" })
  const place = () =>
    screen.getByRole("region", { name: "Schematic" }).parentElement!.style
      .cssText
  const before = place()
  const out = await screen.findByRole("option", { name: "OUT" })
  fireEvent.pointerDown(out, { button: 0, clientX: 100, clientY: 100 })
  fireEvent.pointerMove(bench, { clientX: 300, clientY: 300 })
  fireEvent.pointerUp(bench)
  expect(place()).toBe(before)
  await user.click(out)
  await user.keyboard("{Enter}")
  await waitFor(() => expect(end("Negative")).toHaveValue("OUT"))

  // The terminal of the other end swaps them, and the list says so.
  await user.clear(end("Negative"))
  await user.keyboard("i")
  const swap = await screen.findByRole("option", { name: /^IN/ })
  expect(swap).toHaveTextContent("Swaps + and −")
  await user.keyboard("n{Enter}")
  await waitFor(() => expect(end("Positive")).toHaveValue("OUT"))
  expect(end("Negative")).toHaveValue("IN")

  await user.clear(end("Negative"))
  await user.keyboard("NOWHERE")
  expect(end("Negative")).toHaveAccessibleDescription(
    'There is no terminal "NOWHERE".'
  )
})

test("an instrument can be taken off the bench again", async () => {
  await openBench()
  await add("DC Source")
  await screen.findByRole("region", { name: "V1 · DC Source" })

  await user.click(
    screen.getByRole("button", { name: "Remove V1 · DC Source from the bench" })
  )

  await waitFor(() =>
    expect(screen.queryByRole("region", { name: "V1 · DC Source" })).toBeNull()
  )
})

test("a multimeter shows the voltage between its terminals after a run", async () => {
  await openBench()
  await add("Multimeter")
  const meter = await screen.findByRole("region", { name: "M1 · Multimeter" })
  const reading = within(meter).getByRole("status", { name: "Voltage of M1" })
  expect(reading).toHaveTextContent("—")

  await user.click(screen.getByRole("button", { name: "Run" }))
  // On IN against ground: the 11 V on the input of the divider.
  await waitFor(() => expect(reading).toHaveTextContent("11 V"))

  await fill("Positive of M1", "OUT")
  await waitFor(() => expect(reading).toHaveTextContent(/^1 V$/))
  expect(backend.measurements.at(-1)?.changes.at(-1)?.edit).toMatchObject({
    type: "set_meter",
    positive: "OUT",
    negative: "GND",
  })
})

test("an instrument dragged to the bench stands where it is dropped", async () => {
  await openBench()
  const bench = screen.getByLabelText("Bench", { selector: "div" })
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Multimeter" })).toBeEnabled()
  )

  // The bench is looked at from (16, 16) at 100%, with cells of 64 pixels: cell (20, 3).
  // jsdom has no drag events, so a mouse event carries what was dragged.
  const drop = new MouseEvent("drop", {
    bubbles: true,
    clientX: 16 + 20 * 64 + 10,
    clientY: 16 + 3 * 64 + 10,
  })
  Object.defineProperty(drop, "dataTransfer", {
    value: { getData: () => "Multimeter" },
  })
  fireEvent(bench, drop)

  const panel = await screen.findByRole("region", { name: "M1 · Multimeter" })
  expect(panel.parentElement!.style.left).toBe(`${16 + 20 * 64}px`)
  expect(panel.parentElement!.style.top).toBe(`${16 + 3 * 64}px`)
})

test("switched on, the wheel zooms the bench over a panel too, until the panel fills the bench", async () => {
  await openBench()
  const schematic = screen.getByRole("region", { name: "Schematic" })
  const zoom = screen.getByRole("button", { name: "Zoom to 100%" })

  // At first the wheel is for the schematic itself.
  fireEvent.wheel(schematic, { deltaY: -100 })
  expect(zoom).toHaveTextContent("100%")

  await user.click(
    screen.getByRole("button", { name: "Zoom the bench with the wheel" })
  )
  // One notch up is one step.
  fireEvent.wheel(schematic, { deltaY: -100 })
  expect(zoom).toHaveTextContent("125%")
  // The schematic grows along, keeping its own zoom.
  expect(
    schematic.querySelector<HTMLElement>("[style*='scale(1.25)']")
  ).not.toBeNull()

  await user.click(
    within(schematic).getByRole("button", { name: "Fill the bench" })
  )
  fireEvent.wheel(screen.getByRole("region", { name: "Schematic" }), {
    deltaY: -100,
  })
  await user.click(screen.getByRole("button", { name: "Restore" }))
  expect(
    screen.getByRole("button", { name: "Zoom to 100%" })
  ).toHaveTextContent("125%")
})

test("an instrument is renamed in its title bar, and stays where it is", async () => {
  await openBench()
  await add("DC Source")
  const panel = await screen.findByRole("region", { name: "V1 · DC Source" })
  const place = panel.parentElement!.style.cssText

  await user.click(
    within(panel).getByRole("button", { name: "Rename V1 · DC Source" })
  )
  const name = within(panel).getByRole("textbox", {
    name: "Name of V1 · DC Source",
  })
  await user.clear(name)
  await user.type(name, "VCE{Enter}")

  const renamed = await screen.findByRole("region", { name: "VCE · DC Source" })
  expect(renamed.parentElement!.style.cssText).toBe(place)
})

test("after a run, a plotter adds a point when X or Y changes", async () => {
  await openBench()
  await add("DC Source")
  await add("Plotter")
  const plotter = await screen.findByRole("region", { name: "P1 · Plotter" })
  const inPlotter = within(plotter)
  const points = inPlotter.getByRole("status", { name: "Points of P1" })
  const source = await screen.findByRole("region", { name: "V1 · DC Source" })
  const setVoltage = async (text: string) => {
    const voltage = within(source).getByRole("combobox", {
      name: "Voltage of V1",
    })
    await user.clear(voltage)
    await user.type(voltage, `${text}{Enter}`)
  }

  // From the list, and as a formula.
  await user.type(
    inPlotter.getByRole("combobox", { name: "X of P1" }),
    "{ArrowDown}"
  )
  await user.click(await screen.findByRole("option", { name: /^V1.Voltage/ }))
  await user.keyboard("{Enter}")
  await waitFor(() =>
    expect(inPlotter.getByRole("combobox", { name: "X of P1" })).toHaveValue(
      "V1.Voltage"
    )
  )
  await user.type(
    inPlotter.getByRole("combobox", { name: "Y of P1" }),
    "V1.Voltage / V1.Current{Enter}"
  )

  expect(points).toHaveTextContent("0 points")

  await user.click(screen.getByRole("button", { name: "Run" }))
  await waitFor(() => expect(points).toHaveTextContent("1 point"))
  await setVoltage("11")
  await waitFor(() => expect(points).toHaveTextContent("2 points"))
  expect(
    await inPlotter.findByRole("group", { name: "Plot of P1" })
  ).toBeVisible()

  // Other axes are of the same points, each spread as it is chosen.
  const logarithmic = (axis: string) =>
    within(screen.getByRole("region", { name: "P1 · Plotter" })).getByRole(
      "button",
      { name: `Logarithmic ${axis}` }
    )
  await user.click(logarithmic("X"))
  await waitFor(() =>
    expect(logarithmic("X")).toHaveAttribute("aria-pressed", "true")
  )
  expect(logarithmic("Y")).toHaveAttribute("aria-pressed", "false")
  expect(points).toHaveTextContent("2 points")

  // What is not along X or Y gives no point.
  await add("Multimeter")
  await screen.findByRole("region", { name: "M1 · Multimeter" })
  expect(points).toHaveTextContent("2 points")

  // Filling the bench it goes on.
  await user.click(inPlotter.getByRole("button", { name: "Fill the bench" }))
  await user.click(screen.getByRole("button", { name: "Restore" }))
  const again = within(screen.getByRole("region", { name: "P1 · Plotter" }))
  const pointsNow = () => again.getByRole("status", { name: "Points of P1" })
  await setVoltage("22")
  await waitFor(() => expect(pointsNow()).toHaveTextContent("3 points"))

  // Cleared, the next run begins with what is set now.
  await user.click(screen.getByRole("button", { name: "Clear" }))
  expect(pointsNow()).toHaveTextContent("0 points")
  await user.click(screen.getByRole("button", { name: "Run" }))
  await waitFor(() => expect(pointsNow()).toHaveTextContent(/^1 point$/))
  const stored = JSON.parse(
    localStorage.getItem("manhattan.bench.plots.p1")!
  ) as Record<string, Record<string, number>[]>
  expect(stored.P1.map((sample) => sample["V1.Voltage"])).toEqual([22])

  // Without another run, it stays empty until something changes.
  await user.click(screen.getByRole("button", { name: "Clear" }))
  await user.click(logarithmic("Y"))
  await waitFor(() =>
    expect(logarithmic("Y")).toHaveAttribute("aria-pressed", "true")
  )
  await user.click(logarithmic("X"))
  await waitFor(() =>
    expect(logarithmic("X")).toHaveAttribute("aria-pressed", "false")
  )
  expect(pointsNow()).toHaveTextContent("0 points")
  await setVoltage("44")
  await waitFor(() => expect(pointsNow()).toHaveTextContent(/^1 point$/))
})

/** A source whose voltage is that of a sweeper, and a plotter of its voltage and current. */
async function openSweep() {
  await openBench()
  await add("DC Source")
  await add("Plotter")
  await add("Sweeper")
  const plotter = within(
    await screen.findByRole("region", { name: "P1 · Plotter" })
  )
  for (const [axis, reading] of [
    ["X", "V1.Voltage"],
    ["Y", "V1.Current"],
  ]) {
    const field = plotter.getByRole("combobox", { name: `${axis} of P1` })
    await user.type(field, `${reading}{Enter}`)
    await waitFor(() => expect(field).toHaveValue(reading))
  }
  const sweeper = within(
    await screen.findByRole("region", { name: "S1 · Sweeper" })
  )
  expect(
    sweeper.getByText("Use S1.Value in a field of another instrument.")
  ).toBeVisible()
  await fill("Points of S1", "6")
  await fill("Voltage of V1", "S1.Value")
  // At rest it is at the start.
  await told("Voltage of V1", "= 0 V")
  await waitFor(() => expect(backend.measurements).toHaveLength(1))
  await waitFor(() => expect(sweptVolts()).toEqual([0]))
  await user.click(screen.getByRole("button", { name: "Clear" }))
  backend.measurements.length = 0
  return { plotter, sweeper }
}

/** What a reading was at every point of the plotter. */
const sweptVolts = (reading = "V1.Voltage") =>
  (
    JSON.parse(localStorage.getItem("manhattan.bench.plots.p1") ?? "{}") as {
      P1?: Record<string, number>[]
    }
  ).P1?.map((sample) => sample[reading]) ?? []

test("the environment sets how warm the circuit is, for the sweeper and a series too", async () => {
  const { plotter, sweeper } = await openSweep()
  await add("Environment")
  const environment = within(
    await screen.findByRole("region", { name: "Environment" })
  )
  const field = () =>
    environment.getByRole("combobox", {
      name: "Temperature of the environment",
    })
  expect(field()).toHaveValue("25")

  // Adjusting it measures, as with a source.
  await user.clear(field())
  await user.type(field(), "85{Enter}")
  await waitFor(() =>
    expect(
      environment.getByRole("status", {
        name: "Temperature in the environment",
      })
    ).toHaveTextContent("85 °C")
  )
  // Colder than it can be, it stays as it was.
  await user.clear(field())
  await user.type(field(), "-60")
  expect(field()).toBeInvalid()
  await user.keyboard("{Escape}")
  expect(field()).toHaveValue("85")
  await user.click(screen.getByRole("button", { name: "Clear" }))

  await choose("Quantity of S1", "Temperature")
  await waitFor(() =>
    expect(sweeper.getByRole("combobox", { name: "End of S1" })).toHaveValue(
      "100"
    )
  )
  await fill("Temperature of the environment", "S1.Value")
  await fill("Voltage of V1", "5")
  await told("Temperature of the environment", "= 0 °C")
  await user.click(screen.getByRole("button", { name: "Clear" }))

  await fill("Series of P1", "Environment.Temperature")
  await user.click(screen.getByRole("button", { name: "Run" }))

  await waitFor(() =>
    expect(
      within(plotter.getByRole("list", { name: "Series of P1" }))
        .getAllByRole("listitem")
        .map(({ textContent }) => textContent)
    ).toEqual(expect.arrayContaining(["0 °C", "20 °C", "100 °C"]))
  )
  expect(field()).toHaveValue("S1.Value")

  // Without the environment it is 25 °C again.
  await user.click(
    screen.getByRole("button", {
      name: "Remove Environment from the bench",
    })
  )
  await sweeper.findByText("Use S1.Value in a field of another instrument.")
  await waitFor(() =>
    expect(
      backend.measurements
        .at(-1)
        ?.changes.map(({ edit }) => edit)
        .filter((edit) => edit.type === "set_environment" && edit.celsius)
    ).toEqual([])
  )
})

test("the scroll resolution is chosen on the bench, for every number, and remembered", async () => {
  await openBench()
  await add("DC Source")
  const source = await screen.findByRole("region", { name: "V1 · DC Source" })
  const voltage = within(source).getByRole("combobox", {
    name: "Voltage of V1",
  })

  await user.click(screen.getByRole("combobox", { name: "Scroll resolution" }))
  await user.click(await screen.findByRole("option", { name: /Fine.*E12/ }))
  fireEvent.wheel(voltage, { deltaY: -100 })

  await waitFor(() => expect(voltage).toHaveValue("5.6"))
  expect(localStorage.getItem("manhattan.scrollResolution")).toBe('"fine"')
})

test("a source follows a sweeper through its range, and the plotters get every step", async () => {
  const { plotter } = await openSweep()

  await user.click(screen.getByRole("button", { name: "Run" }))

  // From 0 to 5 V, in 6 points.
  await waitFor(() => expect(sweptVolts()).toEqual([0, 1, 2, 3, 4, 5]))
  expect(await screen.findByRole("button", { name: "Run" })).toBeEnabled()
  expect(
    plotter.getByRole("status", { name: "Points of P1" })
  ).toHaveTextContent("6 points")
  expect(screen.getByRole("combobox", { name: "Voltage of V1" })).toHaveValue(
    "S1.Value"
  )
  // It shows what the start gives again, which is no point of the plot.
  await waitFor(() =>
    expect(
      screen.getByRole("status", { name: "Current of V1" })
    ).toHaveTextContent("0 A")
  )
  expect(sweptVolts()).toHaveLength(6)
})

test("two sources follow the same sweeper, each by its own formula, and so does an axis", async () => {
  const { plotter } = await openSweep()
  await add("DC Source")
  await fill("Voltage of V2", "S1.Value / 10")
  await fill("X of P1", "S1.Value")
  await waitFor(() =>
    expect(plotter.getByRole("combobox", { name: "X of P1" })).toHaveValue(
      "S1.Value"
    )
  )
  await reads("Voltage of V2", "0 V")
  await user.click(screen.getByRole("button", { name: "Clear" }))

  await user.click(screen.getByRole("button", { name: "Run" }))

  await waitFor(() => expect(sweptVolts()).toEqual([0, 1, 2, 3, 4, 5]))
  expect(sweptVolts("V2.Voltage")).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5])
  await waitFor(() =>
    expect(
      plotter.getByRole("status", { name: "Points of P1" })
    ).toHaveTextContent("6 points")
  )
})

/** Types over what is in a field of the bench. */
async function fill(name: string, text: string) {
  const field = await screen.findByRole(
    name.startsWith("Name of") ? "textbox" : "combobox",
    { name }
  )
  await user.clear(field)
  await user.type(field, `${text}{Enter}`)
}

/** Takes one from the list of a dropdown. */
async function choose(name: string, option: string) {
  // Its name goes on with what is chosen now.
  await user.click(
    await screen.findByRole("combobox", { name: new RegExp(`^${name}: `) })
  )
  await user.click(await screen.findByRole("option", { name: option }))
}

/** Presses one of the ways that are side by side. */
async function press(name: string, option: string) {
  const group = await screen.findByRole("group", { name })
  await user.click(within(group).getByRole("button", { name: option }))
}

/** Waits until a field says this about what is in it. */
const told = (name: string, text: string) =>
  waitFor(() =>
    expect(screen.getByRole("combobox", { name })).toHaveAccessibleDescription(
      text
    )
  )

/** Waits until an instrument reads this. */
const reads = (name: string, text: string) =>
  waitFor(() =>
    expect(screen.getByRole("status", { name })).toHaveTextContent(text)
  )

test("a source with a formula follows another one, in a run and under another name", async () => {
  await openBench()
  await add("DC Source")
  await add("DC Source")
  const field = () => screen.findByRole("combobox", { name: "Voltage of V2" })

  await fill("Voltage of V2", "V1.Voltage / 10")
  await reads("Voltage of V2", "500 mV")
  expect(await field()).toHaveValue("V1.Voltage / 10")
  await told("Voltage of V2", "= 500 mV")

  await fill("Voltage of V1", "3")
  await reads("Voltage of V2", "300 mV")

  const source = await screen.findByRole("region", { name: "V1 · DC Source" })
  await user.click(
    within(source).getByRole("button", { name: "Rename V1 · DC Source" })
  )
  await fill("Name of V1 · DC Source", "VCE")
  await waitFor(async () =>
    expect(await field()).toHaveValue("VCE.Voltage / 10")
  )

  // A number takes the place of the formula.
  await fill("Voltage of V2", "2 V")
  await reads("Voltage of V2", "2 V")
})

test("the range of a sweeper follows from a source, also when that is renamed", async () => {
  const { sweeper } = await openSweep()
  await add("DC Source")
  await screen.findByRole("region", { name: "V2 · DC Source" })
  await fill("Voltage of V2", "4")
  await fill("Start of S1", "V2.Voltage / 2")
  await told("Start of S1", "= 2 V")
  await fill("End of S1", "V2.Voltage + 500 mV")
  await fill("Points of S1", "V2.Voltage / 2 V + 4")
  await told("Points of S1", "= 6")

  // What it drives cannot be what it follows from.
  const end = sweeper.getByRole("combobox", { name: "End of S1" })
  await user.clear(end)
  await user.type(end, "V1.Voltage")
  expect(end).toHaveAccessibleDescription(/goes round in a circle/)
  await user.clear(end)
  await user.type(end, "5 mA")
  expect(end).toHaveAccessibleDescription(
    "This is in A, and it has to be in V."
  )
  await user.keyboard("{Escape}{Escape}")

  await user.click(
    screen.getByRole("button", { name: "Rename V2 · DC Source" })
  )
  await fill("Name of V2 · DC Source", "VR")
  await waitFor(() => expect(end).toHaveValue("VR.Voltage + 500 mV"))
  await user.click(screen.getByRole("button", { name: "Clear" }))
  await user.click(screen.getByRole("button", { name: "Run" }))

  await waitFor(() => expect(sweptVolts()).toEqual([2, 2.5, 3, 3.5, 4, 4.5]))
})

test("a formula goes on naming a sweeper that is renamed", async () => {
  await openSweep()
  await user.click(screen.getByRole("button", { name: "Rename S1 · Sweeper" }))
  await fill("Name of S1 · Sweeper", "VC")

  await waitFor(() =>
    expect(screen.getByRole("combobox", { name: "Voltage of V1" })).toHaveValue(
      "VC.Value"
    )
  )
  await user.click(screen.getByRole("button", { name: "Run" }))
  await waitFor(() => expect(sweptVolts()).toEqual([0, 1, 2, 3, 4, 5]))
})

test("a formula is typed with the names on the bench, which Tab completes", async () => {
  await openBench()
  await add("DC Source")
  await add("DC Source")
  const field = await screen.findByRole("combobox", { name: "Voltage of V2" })

  await user.clear(field)
  // Its own value would go round in a circle.
  expect(
    (await screen.findAllByRole("option")).map((option) =>
      option.getAttribute("aria-label")
    )
  ).toEqual(["V1.Voltage, 5 V"])
  await user.type(field, "2 * v1")
  await user.tab()
  expect(field).toHaveValue("2 * V1.Voltage")
  expect(field).toHaveFocus()
  await user.tab()

  await reads("Voltage of V2", "10 V")
  await told("Voltage of V2", "= 10 V")
})

test("after a number in a formula, the unit that fits the field comes first", async () => {
  await openBench()
  await add("DC Source")
  await add("DC Source")
  await press("Mode of V2", "Current")
  const field = await screen.findByRole("combobox", { name: "Current of V2" })

  await user.clear(field)
  await user.type(field, "V1.Voltage / 10 k")
  await user.tab()
  expect(field).toHaveValue("V1.Voltage / 10 kΩ")
  await user.keyboard("{Enter}")

  await reads("Current of V2", "500 µA")
})

test("what is wrong with a formula is at its field, while typing and when its source goes", async () => {
  await openBench()
  await add("DC Source")
  await add("DC Source")
  const field = await screen.findByRole("combobox", { name: "Voltage of V2" })

  await user.clear(field)
  await user.type(field, "V9.Voltage")
  expect(field).toHaveAccessibleDescription('There is no setting "V9.Voltage".')
  await user.clear(field)
  await user.type(field, "V2.Voltage")
  expect(field).toHaveAccessibleDescription(/goes round in a circle/)
  expect(field).toBeInvalid()

  await fill("Voltage of V2", "V1.Voltage * 2")
  await told("Voltage of V2", "= 10 V")
  expect(field).toBeValid()
  const source = await screen.findByRole("region", { name: "V1 · DC Source" })
  const volts = screen.getByRole("status", { name: "Voltage of V2" })
  await waitFor(() => expect(volts).toHaveTextContent("10 V"))

  await user.click(within(source).getByRole("button", { name: /^Remove/ }))
  await waitFor(() =>
    expect(field).toHaveAccessibleDescription(
      'There is no setting "V1.Voltage".'
    )
  )
  expect(volts).toHaveTextContent("—")
  const before = backend.measurements.length
  await user.click(screen.getByRole("button", { name: "Run" }))
  expect(backend.measurements).toHaveLength(before)
})

test("with a series, every value of it gets points of its own, until Clear", async () => {
  const { plotter } = await openSweep()
  const field = plotter.getByRole("combobox", { name: "Series of P1" })
  await user.type(field, "V1.Voltage{Enter}")
  await waitFor(() => expect(field).toHaveValue("V1.Voltage"))
  const legend = () =>
    within(plotter.getByRole("list", { name: "Series of P1" }))
      .getAllByRole("listitem")
      .map(({ textContent }) => textContent)

  for (let times = 1; times <= 2; times++) {
    await user.click(await screen.findByRole("button", { name: "Run" }))
    await waitFor(() => expect(sweptVolts()).toHaveLength(6 * times))
    expect(legend()).toEqual(["0 V", "1 V", "2 V", "3 V", "4 V", "5 V"])
  }

  await user.click(screen.getByRole("button", { name: "Clear" }))
  expect(plotter.queryByRole("list", { name: "Series of P1" })).toBeNull()
})

test("along a series, the dropdown for it is in the place of the points", async () => {
  const { sweeper } = await openSweep()
  await press("Spacing of S1", "Series")
  expect(
    await sweeper.findByText("1–2–5 needs a start and an end above 0.")
  ).toBeVisible()
  expect(sweeper.queryByRole("combobox", { name: "Points of S1" })).toBeNull()

  const start = sweeper.getByRole("combobox", { name: "Start of S1" })
  await user.clear(start)
  await user.type(start, "2{Enter}")
  await choose("Series of S1", "E6")
  // It does not touch what the wheel does.
  expect(localStorage.getItem("manhattan.scrollResolution")).toBeNull()
  await sweeper.findByText("3 points")
  await told("Voltage of V1", "= 2 V")
  await user.click(screen.getByRole("button", { name: "Clear" }))
  await user.click(screen.getByRole("button", { name: "Run" }))

  await waitFor(() => expect(sweptVolts()).toEqual([2.2, 3.3, 4.7]))

  // The points were kept for when they count again.
  await press("Spacing of S1", "Linear")
  expect(
    await sweeper.findByRole("combobox", { name: "Points of S1" })
  ).toHaveValue("6")
})

test("a sweep is one measurement, says how far it is, and Stop keeps what there is", async () => {
  const { sweeper } = await openSweep()
  backend.holdMeasurements()

  await user.click(screen.getByRole("button", { name: "Run" }))
  await waitFor(() => expect(sweptVolts()).toEqual([0, 1, 2]))
  expect(backend.measurements).toHaveLength(1)
  expect(
    sweeper.getByRole("status", { name: "Progress of S1" })
  ).toHaveTextContent("3/6")
  expect(screen.queryByRole("button", { name: "Run" })).toBeNull()

  await user.click(screen.getByRole("button", { name: "Stop" }))
  backend.takeHeld()!()

  expect(await screen.findByRole("button", { name: "Run" })).toBeEnabled()
  expect(sweptVolts()).toEqual([0, 1, 2])
})

test("the reason why a sweep cannot be measured is on the sweeper", async () => {
  const { sweeper } = await openSweep()
  await add("DC Source")
  await screen.findByRole("region", { name: "V2 · DC Source" })
  await fill("Voltage of V2", "1 V / (S1.Value - 1 V) * 1 V")
  await reads("Voltage of V2", "-1 V")
  await user.click(screen.getByRole("button", { name: "Clear" }))
  await user.click(screen.getByRole("button", { name: "Run" }))
  expect(await sweeper.findByRole("alert")).toHaveTextContent(
    /^Steps that could not be measured: 1\. .*divided by 0/
  )
  expect(sweptVolts()).toEqual([0, 2, 3, 4, 5])
})

test("a plotter keeps its points and goes on reading a source that is renamed", async () => {
  await openBench()
  await add("DC Source")
  await add("Plotter")
  const plotter = await screen.findByRole("region", { name: "P1 · Plotter" })
  const fieldOf = (axis: string) =>
    within(plotter).getByRole("combobox", { name: `${axis} of P1` })
  await user.type(fieldOf("X"), "V1.Voltage{Enter}")
  await waitFor(() => expect(fieldOf("X")).toHaveValue("V1.Voltage"))
  await user.type(fieldOf("Y"), "V1.Current{Enter}")
  await user.click(screen.getByRole("button", { name: "Run" }))
  await within(plotter).findByRole("group", { name: "Plot of P1" })

  const source = await screen.findByRole("region", { name: "V1 · DC Source" })
  await user.click(
    within(source).getByRole("button", { name: "Rename V1 · DC Source" })
  )
  const name = within(source).getByRole("textbox", {
    name: "Name of V1 · DC Source",
  })
  await user.clear(name)
  await user.type(name, "VCE{Enter}")

  await waitFor(() => expect(fieldOf("Y")).toHaveValue("VCE.Current"))
  expect(fieldOf("X")).toHaveValue("VCE.Voltage")
  await screen.findByRole("region", { name: "VCE · DC Source" })
  expect(
    within(plotter).getByRole("status", { name: "Points of P1" })
  ).toHaveTextContent(/^1 point$/)
  expect(
    within(plotter).getByRole("group", { name: "Plot of P1" })
  ).toBeVisible()
})

test("the wheel over a value changes it and measures again, also when the wheel zooms the bench", async () => {
  await openBench()
  await add("DC Source")
  const source = await screen.findByRole("region", { name: "V1 · DC Source" })
  const voltage = within(source).getByRole("combobox", {
    name: "Voltage of V1",
  })
  await user.click(screen.getByRole("button", { name: "Run" }))
  await user.click(
    screen.getByRole("button", { name: "Zoom the bench with the wheel" })
  )

  // From 5 V to 10, 20, 50 and 100 V, and one back, over 11 kΩ.
  for (let k = 0; k < 4; k++) fireEvent.wheel(voltage, { deltaY: -100 })
  fireEvent.wheel(voltage, { deltaY: 100 })

  await waitFor(() => expect(voltage).toHaveValue("50"))
  await waitFor(() =>
    expect(
      within(source).getByRole("status", { name: "Current of V1" })
    ).toHaveTextContent("4.55 mA")
  )
  expect(
    screen.getByRole("button", { name: "Zoom to 100%" })
  ).toHaveTextContent("100%")
})

test("while a value turns, one measurement runs at a time and then the newest value is measured and saved", async () => {
  await openBench()
  await add("DC Source")
  const source = await screen.findByRole("region", { name: "V1 · DC Source" })
  const voltage = within(source).getByRole("combobox", {
    name: "Voltage of V1",
  })
  const amps = within(source).getByRole("status", { name: "Current of V1" })
  await user.click(screen.getByRole("button", { name: "Run" }))
  await waitFor(() => expect(amps).toHaveTextContent("455 µA"))
  backend.holdMeasurements()

  // To 10 V, which is measured, and on to 100 V meanwhile.
  fireEvent.wheel(voltage, { deltaY: -100 })
  await waitFor(() => expect(measuredValues()).toEqual([5, 10]))
  for (let k = 0; k < 3; k++) fireEvent.wheel(voltage, { deltaY: -100 })
  await waitFor(() => expect(voltage).toHaveValue("100"))
  expect(measuredValues()).toEqual([5, 10])

  // What was running is shown, and only the newest value follows.
  act(() => backend.takeHeld()!())
  await waitFor(() => expect(amps).toHaveTextContent("909 µA"))
  await waitFor(() => expect(measuredValues()).toEqual([5, 10, 100]))
  act(() => backend.takeHeld()!())
  await waitFor(() => expect(amps).toHaveTextContent("9.09 mA"))

  // Saved while it turns: the last value counts.
  fireEvent.wheel(voltage, { deltaY: 100 })
  await user.click(screen.getByRole("button", { name: /^Save/ }))
  await waitFor(() => expect(backend.changes).toHaveLength(1))
  expect(backend.changes[0].body).toMatchObject({
    edits: [{ type: "set_supply", value: 50 }],
  })
})

test("a point has the settings that it was measured with, also when those changed meanwhile", async () => {
  await openBench()
  await add("Sweeper")
  await add("Plotter")
  const plotter = await screen.findByRole("region", { name: "P1 · Plotter" })
  for (const axis of ["X", "Y"]) {
    const field = within(plotter).getByRole("combobox", {
      name: `${axis} of P1`,
    })
    await user.type(field, "S1.Value{Enter}")
    await waitFor(() => expect(field).toHaveValue("S1.Value"))
  }
  const start = await screen.findByRole("combobox", { name: "Start of S1" })
  await user.clear(start)
  await user.type(start, "1{Enter}")
  await user.click(screen.getByRole("button", { name: "Run" }))
  await waitFor(() => expect(plottedValues()).toEqual([1]))
  backend.holdMeasurements()

  fireEvent.wheel(start, { deltaY: -100 })
  await waitFor(() => expect(backend.measurements).toHaveLength(2))
  for (let k = 0; k < 2; k++) fireEvent.wheel(start, { deltaY: -100 })
  await waitFor(() => expect(start).toHaveValue("10"))
  act(() => backend.takeHeld()!())
  await waitFor(() => expect(plottedValues()).toEqual([1, 2]))
  await waitFor(() => expect(backend.measurements).toHaveLength(3))
  act(() => backend.takeHeld()!())
  await waitFor(() => expect(plottedValues()).toEqual([1, 2, 10]))
})

test("a measurement from before an instrument was renamed is not waited for", async () => {
  await openBench()
  await add("DC Source")
  const source = await screen.findByRole("region", { name: "V1 · DC Source" })
  await user.click(screen.getByRole("button", { name: "Run" }))
  await within(source).findByText("455 µA")
  backend.holdMeasurements()
  fireEvent.wheel(
    within(source).getByRole("combobox", { name: "Voltage of V1" }),
    { deltaY: -100 }
  )
  await waitFor(() => expect(backend.measurements).toHaveLength(2))

  await user.click(
    within(source).getByRole("button", { name: "Rename V1 · DC Source" })
  )
  const name = within(source).getByRole("textbox", {
    name: "Name of V1 · DC Source",
  })
  await user.clear(name)
  await user.type(name, "VCE{Enter}")

  // The one that waits gets no answer, and the new name is measured all the same.
  backend.takeHeld()
  await waitFor(() => {
    act(() => backend.takeHeld()?.())
    expect(
      screen.getByRole("status", { name: "Current of VCE" })
    ).toHaveTextContent("909 µA")
  })
})

/** What V1 was set to in every measurement that was asked for. */
const measuredValues = () =>
  backend.measurements.map(
    ({ changes }) =>
      changes.flatMap(({ edit }) =>
        edit.type === "set_supply" ? [edit.value] : []
      )[0]
  )

/** Where the sweeper was at every point of P1. */
const plottedValues = () => {
  const plots = JSON.parse(
    localStorage.getItem("manhattan.bench.plots.p1") ?? "{}"
  ) as {
    P1?: Record<string, number>[]
  }
  return (plots.P1 ?? []).map((sample) => sample["S1.Value"])
}

test("an instrument cannot be called as another one, whatever its kind", async () => {
  await openBench()
  await add("DC Source")
  await add("Multimeter")
  const source = await screen.findByRole("region", { name: "V1 · DC Source" })
  await screen.findByRole("region", { name: "M1 · Multimeter" })
  await user.click(
    within(source).getByRole("button", { name: "Rename V1 · DC Source" })
  )
  const name = within(source).getByRole("textbox", {
    name: "Name of V1 · DC Source",
  })
  await user.clear(name)
  await user.type(name, "m1{Enter}")
  expect(name).toBeInvalid()

  await user.click(document.body)
  expect(screen.getByRole("region", { name: "V1 · DC Source" })).toBeVisible()
  expect(screen.getByRole("region", { name: "M1 · Multimeter" })).toBeVisible()
})

test("without room in the browser the plotters go on, and it says so", async () => {
  await openBench()
  await add("DC Source")
  await add("Plotter")
  const plotter = await screen.findByRole("region", { name: "P1 · Plotter" })
  for (const axis of ["X", "Y"]) {
    const field = within(plotter).getByRole("combobox", {
      name: `${axis} of P1`,
    })
    await user.type(field, "V1.Voltage{Enter}")
    await waitFor(() => expect(field).toHaveValue("V1.Voltage"))
  }
  const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError")
  })

  await user.click(screen.getByRole("button", { name: "Run" }))
  await screen.findByText(/The browser has no room left/)
  expect(
    within(plotter).getByRole("status", { name: "Points of P1" })
  ).toHaveTextContent("1 point")
  full.mockRestore()
  await user.click(screen.getByRole("button", { name: /Clear/ }))
})
