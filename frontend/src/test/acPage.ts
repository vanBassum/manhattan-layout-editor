import { fireEvent, screen } from "@testing-library/react"

import { button, choose, openPage, user } from "@/test/simulationPage"

export const chart = () =>
  screen.getByRole("group", { name: "Frequency response" })

/** With the signal on IN, that nobody chose before. */
export async function open() {
  await openPage()
  await choose(/^Analysis/, "Frequency response (AC)")
  await choose(/^Source of the signal/, "IN")
  await screen.findByRole("group", { name: "CH2" })
}

export async function run() {
  await user.click(button("Run"))
  await screen.findByRole("button", { name: "Measurement: Valid" })
}

/** The chart is 800 wide with two axes, so the curves are from 68 to 732. */
export const pointAt = (part: number) =>
  fireEvent.pointerMove(chart(), { clientX: 68 + part * 664, clientY: 100 })
