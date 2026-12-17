import { fireEvent, screen } from "@testing-library/react"

import { button, openPage, user } from "@/test/simulationPage"

/** Nobody set a sweep, so it is the suggestion: IN from 0 to 10 V, with OUT as its channel. */
export async function open() {
  await openPage()
  await user.click(sweepSwitch())
  await screen.findByText("11 simulations")
}

export const sweepSwitch = () => screen.getByRole("switch", { name: "Sweep" })

export const chart = () =>
  screen.getByRole("group", { name: "Parameter sweep" })

export const isValid = () =>
  screen.findByRole("button", { name: "Measurement: Valid" })

export const old = /The circuit or the settings changed/

export async function run() {
  await user.click(button("Run"))
  await isValid()
}

/** The chart is 800 wide, with the curves from 68 to 780. */
export const pointAt = (part: number) =>
  fireEvent.pointerMove(chart(), { clientX: 68 + part * 712, clientY: 100 })
