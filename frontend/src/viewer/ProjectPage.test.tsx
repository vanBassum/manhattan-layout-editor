import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { act } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { App } from "@/App"
import { AppProviders } from "@/AppProviders"
import { FakeBackend } from "@/test/FakeBackend"

let backend: FakeBackend
let user: ReturnType<typeof userEvent.setup>

beforeEach(() => {
  backend = new FakeBackend()
  user = userEvent.setup()
})

afterEach(() => vi.useRealTimers())

async function open(address = "/projects/p1/schematic") {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={[address]}>
        <App />
      </MemoryRouter>
    </AppProviders>
  )
  await screen.findByRole("group")
  await drawn("R1 10k")
}

/** A text in the drawing, once it is there. */
const drawn = (text: string) =>
  within(screen.getByRole("group")).findByText(text)

const place = () => screen.getByTestId("view").getAttribute("transform")
const isDimmed = (element: Element) => element.closest("[opacity]") !== null
const titleOf = (element: Element) =>
  element.querySelector(":scope > title")?.textContent
/** The wire or pin with this tooltip. */
const titled = (title: string) =>
  [...document.querySelectorAll("g")].find((g) => titleOf(g) === title)!
const wire = () => titled("OUT")
const rings = () =>
  [...document.querySelectorAll("[data-ring]")].map((ring) =>
    titleOf(ring.parentElement!)
  )

test("a part lights up when it is clicked, until Escape", async () => {
  await open()

  await user.click(await drawn("R1 10k"))

  expect(isDimmed(await drawn("R1 10k"))).toBe(false)
  expect(isDimmed(await drawn("R2 1k"))).toBe(true)
  expect(isDimmed(wire())).toBe(true)
  expect(screen.getByLabelText("Value of R1")).toHaveValue("10k")

  await user.keyboard("{Escape}")
  expect(isDimmed(await drawn("R2 1k"))).toBe(false)
  expect(screen.queryByLabelText("Value of R1")).not.toBeInTheDocument()
})

test("a net lights up with every pin on it", async () => {
  await open()

  await user.click(wire())

  expect(isDimmed(wire())).toBe(false)
  expect(isDimmed(await drawn("R1 10k"))).toBe(true)
  expect(rings()).toEqual(["R1.2 · OUT", "R2.1 · OUT"])
})

test("a pin lights up with its part and its net, and leads to the net", async () => {
  await open()

  await user.click(titled("R2.1 · OUT"))
  expect(isDimmed(await drawn("R2 1k"))).toBe(false)
  expect(isDimmed(await drawn("R1 10k"))).toBe(true)
  expect(isDimmed(wire())).toBe(false)

  await user.click(screen.getByRole("button", { name: "GND" }))
  expect(rings()).toEqual(["R2.2 · GND"])
})

test("dragging moves the drawing and selects nothing", async () => {
  await open()
  const before = place()
  const part = await drawn("R1 10k")

  await user.pointer([
    { target: part, keys: "[MouseLeft>]", coords: { x: 100, y: 100 } },
    { target: part, coords: { x: 150, y: 120 } },
    { target: part, keys: "[/MouseLeft]", coords: { x: 150, y: 120 } },
  ])

  expect(place()).not.toBe(before)
  expect(screen.queryByLabelText("Value of R1")).not.toBeInTheDocument()

  await user.click(screen.getByRole("button", { name: "Show everything" }))
  expect(place()).toBe(before)
})

test("a change by somebody else comes in, and the user stays where they are", async () => {
  await open()
  await user.click(await drawn("R1 10k"))
  fireEvent.wheel(screen.getByRole("group"), { deltaY: -300, clientX: 200 })
  const before = place()

  act(() => backend.setR1("22k"))

  expect(isDimmed(await drawn("R1 22k"))).toBe(false)
  expect(isDimmed(await drawn("R2 1k"))).toBe(true)
  expect(screen.getByLabelText("Value of R1")).toHaveValue("22k")
  expect(place()).toBe(before)
})

test("after a lost connection it catches up with what it missed", async () => {
  await open()
  vi.useFakeTimers({ shouldAdvanceTime: true })

  act(() => backend.disconnect())
  expect(
    screen.getByRole("button", { name: "Not connected" })
  ).toBeInTheDocument()
  backend.setR1("22k")
  await act(() => vi.advanceTimersByTimeAsync(3000))

  await drawn("R1 22k")
  expect(
    screen.queryByRole("button", { name: "Not connected" })
  ).not.toBeInTheDocument()
})

test("each side keeps its own place, and the selection goes along", async () => {
  await open()
  await user.click(await drawn("R1 10k"))
  fireEvent.wheel(screen.getByRole("group"), { deltaY: -300 })
  const before = place()

  await user.click(screen.getByRole("link", { name: "Board" }))
  expect(isDimmed(await drawn("R2 1k"))).toBe(true)
  expect(place()).not.toBe(before)

  await user.click(screen.getByRole("link", { name: "Schematic" }))
  await drawn("R1 10k")
  expect(place()).toBe(before)
})

test("a new value is sent as an edit of the version on the screen", async () => {
  await open()
  await user.click(await drawn("R1 10k"))

  const field = screen.getByLabelText("Value of R1")
  await user.clear(field)
  await user.type(field, "4k7{Enter}")

  await drawn("R1 4k7")
  expect(backend.changes).toEqual([
    {
      path: "edits",
      body: {
        version: 1,
        summary: "Set R1 to 4k7",
        edits: [{ type: "set_value", reference: "R1", value: "4k7" }],
      },
    },
  ])
  expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
})

test("a value that somebody else changes meanwhile is not overwritten", async () => {
  await open()
  await user.click(await drawn("R1 10k"))
  await user.type(screen.getByLabelText("Value of R1"), "5")

  act(() => backend.setR1("22k"))
  await drawn("R1 22k")

  await user.type(screen.getByLabelText("Value of R1"), "{Enter}")
  expect(screen.getByLabelText("Value of R1")).toHaveValue("22k")
  expect(backend.changes).toEqual([])
})

test("a refused change says why, and what was typed stays", async () => {
  await open()
  await user.click(await drawn("R1 10k"))
  backend.refusal = "That is not possible."

  await user.type(screen.getByLabelText("Value of R1"), "!{Enter}")

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "That is not possible."
  )
  expect(screen.getByLabelText("Value of R1")).toHaveValue("10k!")
})

test("undo and redo, with the buttons and with the keys", async () => {
  await open()
  expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled()
  act(() => backend.setR1("22k"))
  await drawn("R1 22k")

  await user.click(screen.getByRole("button", { name: "Undo" }))
  await drawn("R1 10k")
  await user.click(screen.getByRole("button", { name: "Redo" }))
  await drawn("R1 22k")

  await user.keyboard("{Control>}z{/Control}")
  await drawn("R1 10k")
  await user.keyboard("{Control>}y{/Control}")
  await drawn("R1 22k")
})

test("an old version can be looked at and brought back, but not changed", async () => {
  await open()
  act(() => backend.setR1("22k"))
  await user.click(await drawn("R1 22k"))

  await user.click(screen.getByRole("tab", { name: "History" }))
  await user.click(screen.getByRole("button", { name: /Draw it/ }))
  await drawn("R1 10k")
  expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled()
  await user.click(screen.getByRole("tab", { name: "Details" }))
  expect(screen.getByLabelText("Value of R1")).toHaveAttribute("readonly")

  await user.click(screen.getByRole("button", { name: "Restore" }))
  await user.click(screen.getByRole("tab", { name: "History" }))
  expect(
    await screen.findByRole("button", { name: /Back to version 1.*current/ })
  ).toBeInTheDocument()
  expect(screen.queryByText("Version 1")).not.toBeInTheDocument()
  expect(await drawn("R1 10k")).toBeInTheDocument()
})

test("the problems are counted and listed", async () => {
  await open()

  await user.click(screen.getByRole("tab", { name: "Problems 1" }))

  expect(
    screen.getByText("R2.2 does not reach the copper of GND.")
  ).toBeInTheDocument()
})
