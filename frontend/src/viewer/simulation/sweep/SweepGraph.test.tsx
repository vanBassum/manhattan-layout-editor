import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { expect, test } from "vitest"

import {
  backend,
  button,
  choose,
  detail,
  fill,
  notice,
  openPage,
  user,
} from "@/test/simulationPage"
import {
  open,
  sweepSwitch,
  chart,
  outdated,
  run,
  pointAt,
} from "@/test/sweepPage"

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
    "OUT181.82 mV636.36 mV454.55 mV"
  )

  cleanup()
  await openPage()
  await detail("Points", "11")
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

test("a right click on an axis sets its range and how it is spread", async () => {
  await open()
  await run()

  fireEvent.contextMenu(button("Axis IN"))
  expect(
    await screen.findByRole("button", { name: "Logarithmic" })
  ).toBeDisabled()
  await fill("IN to", "4")
  await user.click(button("Fit this axis"))
  await fill("IN from", "8")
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
  await fill("Voltage to", "500m")
  expect(screen.getByRole("textbox", { name: "Voltage to" })).toHaveValue("500")
  await user.click(button("Logarithmic"))
  expect(
    screen.getByText(/have no place on a logarithmic axis/)
  ).toBeInTheDocument()
})

test("curves are not read as long as it is not known whether they are of what is set now", async () => {
  await open()
  await run()
  const letGo = backend.holdSetup()

  await fill("Swept to", "5")
  pointAt(0.47)

  expect(screen.queryByRole("tooltip")).toBeNull()
  expect(
    screen.queryByRole("button", { name: "Measurement: Valid" })
  ).toBeNull()
  expect(button("Export")).toBeDisabled()
  expect(screen.queryByRole("button", outdated)).toBeNull()

  act(letGo)
  expect(await screen.findByRole("button", outdated)).toBeVisible()
})

test("without an answer about the sweep everything stays, and its curves are not read", async () => {
  await open()
  await run()
  backend.setupProblem = "The backend has a problem."

  await fill("Swept to", "5")

  await notice("The backend has a problem.")
  pointAt(0.47)
  expect(screen.queryByRole("tooltip")).toBeNull()
  expect(chart()).toBeVisible()
  expect(sweepSwitch()).toBeChecked()
  expect(screen.getByRole("textbox", { name: "Swept to" })).toHaveValue("5")
})

test("a hidden trace does not hide that value of another parameter", async () => {
  await open()
  await choose(/^Traces parameter/, "Temperature")
  await detail("Simulations", "44")
  await run()
  await user.click(await screen.findByRole("checkbox", { name: "0 °C" }))

  await user.click(button(/^Swap/))
  await screen.findByRole("button", outdated)
  await run()

  expect(await screen.findByRole("checkbox", { name: "0 V" })).toBeChecked()
})

test("the traces are in a window over the graph, that can be closed and shown again", async () => {
  await open()
  await choose(/^Traces parameter/, "Temperature")
  await run()
  const legend = () => screen.queryByRole("region", { name: "Legend" })
  expect(legend()).toHaveTextContent("75 °C")

  await user.click(button("Close Legend"))
  expect(legend()).toBeNull()
  expect(button("Legend")).toHaveAttribute("aria-pressed", "false")

  await user.click(button("Legend"))
  expect(legend()).toBeVisible()
})

test("closing the window of the cursors takes them away", async () => {
  await open()
  await run()
  await user.click(button("Cursors"))
  expect(screen.getByRole("slider", { name: "Cursor A" })).toBeVisible()

  await user.click(button("Close Cursors"))
  expect(screen.queryByRole("slider", { name: "Cursor A" })).toBeNull()
})

test("folded, a channel is only a label, and that unfolds them again", async () => {
  await open()
  await run()
  expect(screen.getByRole("textbox", { name: /^Scale of CH1/ })).toBeVisible()

  await user.click(button("Fold the channels"))
  expect(screen.queryByRole("textbox", { name: /^Scale of CH1/ })).toBeNull()
  await user.click(button("CH1 OUT"))
  expect(screen.getByRole("textbox", { name: /^Scale of CH1/ })).toBeVisible()
})

test("a scale is typed per division, with a prefix, and Auto takes it back", async () => {
  await open()
  await run()
  const scale = () => screen.getByRole("textbox", { name: "Scale of CH1" })
  expect(scale()).toHaveValue("")
  expect(scale()).toHaveAttribute("placeholder", expect.stringMatching(/^Auto/))

  await fill("Scale of CH1", "125m")
  expect(scale()).toHaveValue("125 mV")
  fireEvent.contextMenu(button("Axis OUT"))
  expect(await screen.findByRole("textbox", { name: "OUT to" })).toHaveValue(
    "1"
  )
  await user.keyboard("{Escape}")

  await fill("Scale of CH1", "2.5 V/div")
  expect(scale()).toHaveValue("2.5 V")
  await fill("Scale of CH1", "nothing")
  expect(scale()).toHaveAttribute("aria-invalid", "true")
  await user.keyboard("{Escape}")
  expect(scale()).toHaveValue("2.5 V")

  await fill("Scale of CH1", "auto")
  expect(scale()).toHaveValue("")
  expect(screen.queryByRole("button", { name: "Axis OUT" })).toBeNull()
  expect(screen.queryByRole("button", outdated)).toBeNull()
})

test("the x-axis shows a reading instead of the parameter, without measuring again", async () => {
  await open()
  await choose(/^Traces parameter/, "Temperature")
  await run()
  const measured = backend.measurements.length

  await choose(/^Reading along x/, "I(R1)")
  await user.click(button("Absolute value along x"))
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent(/^\|I\(R1\)\|/)
  expect(screen.getByRole("region", { name: "Legend" })).toHaveTextContent(
    "75 °C"
  )
  expect(screen.queryByRole("button", outdated)).toBeNull()
  expect(backend.measurements).toHaveLength(measured)

  await user.click(button("Fold the channels"))
  await user.click(button("X-axis |I(R1)|"))
  await choose(/^Reading along x/, "IN, the parameter")
  pointAt(1)
  expect(screen.getByRole("tooltip")).toHaveTextContent(/^IN 10 V/)
})
