import { screen, waitFor, within } from "@testing-library/react"
import { expect, test } from "vitest"

import type { Schemas } from "@/api/client"
import {
  backend,
  button,
  fill,
  hasNotice,
  notice,
  sweep,
  user,
} from "@/test/simulationPage"
import { openWithSignal, pointAt, run, settled } from "@/test/transientPage"

test("a short peak is in sight and can be read at its own time", async () => {
  await openWithSignal()
  await run()

  pointAt(2.05 / 3)
  const table = screen.getByRole("tooltip")
  // It goes up at 1 ms: that is the trigger.
  expect(table).toHaveTextContent("Time +1.05 ms (2.05 ms)")
  expect(table).toHaveTextContent("IN20 V")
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
  await notice("25 °C: It does not add up.")
  // Grey in the legend, with why.
  const legend = screen.getByRole("region", { name: "Legend" })
  expect(
    within(legend).getByLabelText("Failed: It does not add up.")
  ).toBeVisible()
})

test("other settings make the curves old", async () => {
  await openWithSignal()
  await run()
  await fill("Amplitude of IN", "2")

  await notice(
    "The circuit or the settings changed. Run it again to read the curves."
  )
})

/** The parts that were asked for, with every step. */
const windows = () =>
  backend.measurements.flatMap((request) =>
    "window" in request && request.window
      ? [request.window as Schemas["TransientWindow"]]
      : []
  )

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

test("a file that was not made is told in the status, until one is made", async () => {
  URL.createObjectURL = () => {
    throw new Error("The disk is full.")
  }
  URL.revokeObjectURL = () => {}
  await openWithSignal()
  await run()
  const exportValues = async () => {
    await user.click(button("Export"))
    await user.click(
      await screen.findByRole("menuitem", { name: "Values (CSV)" })
    )
  }
  await exportValues()
  await notice("Export and loadingNo file was made. The disk is full.")

  URL.createObjectURL = () => "#"
  await exportValues()
  expect(await hasNotice("No file was made.")).toBe(false)
})

test("a picture has the windows over the graph in it, only when that is chosen", async () => {
  const written: string[] = []
  URL.createObjectURL = (blob) => {
    void readText(blob as Blob).then((text) => written.push(text))
    return "#"
  }
  URL.revokeObjectURL = () => {}
  await openWithSignal()
  await run()
  const picture = async () => {
    await user.click(button("Export"))
    await user.click(
      await screen.findByRole("menuitem", { name: "Picture (SVG)" })
    )
    await waitFor(() => expect(written).toHaveLength(1))
    return written.pop()!
  }
  expect(await picture()).not.toContain(">Measurements<")

  await user.click(button("Export"))
  await user.click(
    await screen.findByRole("menuitemcheckbox", {
      name: "Include panels",
    })
  )
  await user.keyboard("{Escape}")
  expect(await picture()).toContain(">Measurements<")
})
