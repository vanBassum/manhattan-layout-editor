import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { beforeEach } from "vitest"

import { App } from "@/App"
import { AppProviders } from "@/AppProviders"
import { FakeBackend } from "@/test/FakeBackend"

/** New for every test of a file that imports this. */
export let backend: FakeBackend
export let user: ReturnType<typeof userEvent.setup>

beforeEach(() => {
  backend = new FakeBackend()
  user = userEvent.setup()
})

/** The simulation of the divider, as somebody opens it. */
export async function openPage() {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={["/projects/p1/simulation"]}>
        <App />
      </MemoryRouter>
    </AppProviders>
  )
  await screen.findByRole("switch", { name: "Sweep" })
}

export const button = (name: string | RegExp) =>
  screen.getByRole("button", { name })

/** A part of the panel that is in sight. */
export const section = (name: string) =>
  within(screen.getByRole("region", { name, hidden: false }))

export async function choose(menu: RegExp | string, option: string) {
  await user.click(screen.getByRole("combobox", { name: menu }))
  await user.click(await screen.findByRole("option", { name: option }))
}

export async function fill(name: string, text: string) {
  const field = screen.getByRole("textbox", { name })
  await user.clear(field)
  await user.type(field, `${text}{Enter}`)
}

export async function sweep(parameter: string) {
  await user.click(screen.getByRole("switch", { name: "Sweep" }))
  await choose(/^Sweep parameter/, parameter)
}
