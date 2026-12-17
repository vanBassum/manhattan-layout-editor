import { screen, waitFor } from "@testing-library/react"
import { expect } from "vitest"

import { button, openPage, user } from "@/test/simulationPage"

/** IN is 11 V with 10k and 1k, so R1 has 10 mW and R2 has 1 mW. */
export async function open() {
  await openPage()
  await screen.findByText("0 of 2 parts have limits")
  await user.click(screen.getByRole("button", { name: /^Limits/ }))
}

export const section = () => screen.getByRole("region", { name: "Limits" })

export const status = () => screen.getByRole("button", { name: /^Measurement/ })

export async function type(label: string, text: string) {
  await user.type(screen.getByRole("textbox", { name: label }), text)
}

export async function startFor(part: string) {
  await user.click(screen.getByRole("combobox", { name: "Add limits" }))
  await user.click(await screen.findByRole("option", { name: part }))
  await screen.findByRole("dialog", { name: "New limits" })
}

/** For R1, of which it is too little, unless it is for the case. */
export async function addLimits(watts: string, of = "Air (TA)") {
  await startFor("R1 · 10k")
  await type("Name", "Metal film")
  await type("Datasheet", "Vishay MRS25")
  await type("Max in W of Power", watts)
  await user.click(screen.getByRole("combobox", { name: /^Temperature of/ }))
  await user.click(await screen.findByRole("option", { name: of }))
  await type("Power up to, in °C", "70")
  await type("No power left at, in °C", "155")
  await user.click(button("Set"))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
}
