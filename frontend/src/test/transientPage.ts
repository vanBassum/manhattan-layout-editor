import { fireEvent, screen, waitFor } from "@testing-library/react"
import { expect } from "vitest"

import type { Schemas } from "@/api/client"
import { backend, button, choose, openPage, user } from "@/test/simulationPage"

export async function open() {
  await openPage()
  await choose(/^Analysis/, "Transient")
  await screen.findByRole("region", { name: "Signals" })
}

export async function openWithSignal() {
  await open()
  await choose("Add a signal", "IN")
  await screen.findByRole("group", { name: "CH2" })
}

export async function run() {
  await waitFor(() => expect(button("Run")).toBeEnabled())
  await user.click(button("Run"))
  await screen.findByRole("button", { name: /^Measurement: / })
  // Then all of it is in sight, and not only what is around the trigger.
  await user.click(button("Fit"))
}

/** The last measurement over the time that was asked for, as it was set. */
export const lastSettings = () => {
  const edits = backend.measurements.at(-1)!.changes.map(({ edit }) => edit)
  const edit = edits.find(({ type }) => type === "set_transient")
  return (edit as { transient: Schemas["TransientData"] }).transient
}

/** The chart is 800 wide with one axis, so the curves are from 68 to 780. */
export const pointAtScreen = (part: number) =>
  fireEvent.pointerMove(screen.getByRole("group", { name: "Transient" }), {
    clientX: 68 + part * 712,
    clientY: 100,
  })

/**
 * At a part of the 3 ms, with all of it in sight: 400 µs for a division, and the trigger of 1 ms on the line before the
 * middle.
 */
export const pointAt = (part: number) => pointAtScreen((3 * part + 0.6) / 4)

/** When all that comes by itself after a change would have been asked for. */
export const settled = () => new Promise((resolve) => setTimeout(resolve, 400))
