import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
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

async function open(address = "/projects/p1/schematic", r1 = "R1 10k") {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={[address]}>
        <App />
      </MemoryRouter>
    </AppProviders>
  )
  await screen.findByRole("group", sides)
  await drawn(r1)
}

const sides = { name: /^(Schematic|Board|PCB)$/ }
const canvas = () => screen.getByRole("group", sides)
/** A text in the drawing, once it is there. */
const drawn = (text: string) => within(canvas()).findByText(text)

const isDrawn = (text: string) => within(canvas()).queryByText(text) !== null

const place = () => screen.getByTestId("view").getAttribute("transform")
const isDimmed = (element: Element) => element.closest("[opacity]") !== null
const titleOf = (element: Element) =>
  element.querySelector(":scope > title")?.textContent
/** The wire or pin with this tooltip. */
const titled = (title: string) =>
  [...document.querySelectorAll("g")].find((g) => titleOf(g) === title)!
const wire = () => titled("OUT")
/** The parts with a line around them. */
const outlined = () =>
  [...document.querySelectorAll('circle[stroke="var(--selection)"]')].flatMap(
    (circle) =>
      circle.closest<SVGElement>("g:not([data-pin])")?.dataset.part ?? []
  )
const section = (name: string | RegExp) => screen.getByRole("button", { name })
const rings = () =>
  [...document.querySelectorAll("[data-ring]")].map((ring) =>
    titleOf(ring.parentElement!)
  )

test("a part stands out when it is clicked, in the drawing and in the list, until Escape", async () => {
  await open()

  await user.click(await drawn("R1 10k"))

  expect(outlined()).toEqual(["R1"])
  expect(isDimmed(await drawn("R2 1k"))).toBe(false)
  expect(screen.getByRole("button", { name: /^R1.*10k/ })).toHaveAttribute(
    "aria-current",
    "true"
  )
  expect(screen.getByLabelText("Value of R1")).toHaveValue("10k")

  await user.keyboard("{Escape}")
  expect(outlined()).toEqual([])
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

  await user.click(screen.getByRole("button", { name: "Fit" }))
  expect(place()).toBe(before)
})

test("a change by somebody else comes in, and the user stays where they are", async () => {
  await open()
  await user.click(await drawn("R1 10k"))
  fireEvent.wheel(canvas(), { deltaY: -300, clientX: 200 })
  const before = place()

  act(() => backend.setR1("22k"))

  await drawn("R1 22k")
  expect(outlined()).toEqual(["R1"])
  expect(screen.getByLabelText("Value of R1")).toHaveValue("22k")
  expect(place()).toBe(before)
})

test("a page that opens reads everything once", async () => {
  await open()
  await drawn("R1 10k")
  await screen.findByRole("button", { name: /Divider/ })

  expect(backend.reads.toSorted()).toEqual([
    "/api/auth/me",
    "/api/projects",
    "/api/projects/p1/versions",
  ])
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

test("each side keeps its own place and both share the selection, per project and also after coming back", async () => {
  backend.projects.push({ id: "p2", name: "Amplifier" })
  await open()
  const fitted = place()
  await user.click(await drawn("R1 10k"))
  fireEvent.wheel(canvas(), { deltaY: -300 })
  const before = place()

  await user.click(screen.getByRole("link", { name: "PCB" }))
  await drawn("R1 10k")
  expect(outlined()).toEqual(["R1"])
  expect(place()).toBe(fitted)

  // It goes back along as well, also when it is a net.
  await user.click(wire())
  await user.click(screen.getByRole("link", { name: "Schematic" }))
  await waitFor(() => expect(rings()).toEqual(["R1.2 · OUT", "R2.1 · OUT"]))
  expect(place()).toBe(before)
  await user.click(await drawn("R1 10k"))

  // The browser closes, and opens with another project.
  cleanup()
  await open("/projects/p2/schematic")
  expect(outlined()).toEqual([])
  expect(place()).toBe(fitted)

  // And with the first one again.
  cleanup()
  await open("/projects/p1/schematic")
  await waitFor(() => expect(outlined()).toEqual(["R1"]))
  expect(place()).toBe(before)
})

async function setR1(value: string) {
  const field = screen.getByLabelText("Value of R1")
  await user.clear(field)
  await user.type(field, `${value}{Enter}`)
}
const save = () => screen.getByRole("button", { name: "Save" })
const dot = () =>
  within(screen.getByRole("button", { name: /Project Divider/ })).queryByRole(
    "img",
    {
      name: "Not saved",
    }
  )
const onlyEdit = (version: number, value: string) => [
  {
    path: "edits",
    body: {
      version,
      summary: `Set R1 to ${value}`,
      edits: [{ type: "set_value", reference: "R1", value }],
    },
  },
]

test("a change shows at once on every side, and is one version after Save", async () => {
  await open()
  expect(save()).toBeDisabled()
  await user.click(await drawn("R1 10k"))
  await setR1("5k")
  await setR1("4k7")

  await drawn("R1 4k7")
  expect(dot()).toBeInTheDocument()
  await user.click(screen.getByRole("link", { name: "PCB" }))
  await drawn("R1 4k7")
  expect(screen.getByLabelText("Value of R1")).toHaveValue("4k7")
  expect(backend.changes).toEqual([])

  await user.click(save())
  await waitFor(() => expect(save()).toBeDisabled())
  expect(backend.changes).toEqual(onlyEdit(1, "4k7"))
  expect(dot()).toBeNull()
  expect(isDrawn("R1 4k7")).toBe(true)
  expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled()
})

test("Ctrl+S saves too, with what is still being typed", async () => {
  await open()
  await user.click(await drawn("R1 10k"))
  const field = screen.getByLabelText("Value of R1")
  await user.clear(field)
  await user.type(field, "4k7{Control>}s{/Control}")

  await waitFor(() => expect(backend.changes).toEqual(onlyEdit(1, "4k7")))
  await drawn("R1 4k7")
})

test("holding Ctrl+S, or pressing it twice, saves once", async () => {
  await open()
  await user.click(await drawn("R1 10k"))
  await setR1("4k7")
  await drawn("R1 4k7")

  const press = (repeat: boolean) =>
    fireEvent.keyDown(window, { key: "s", ctrlKey: true, repeat })
  press(false)
  press(true)
  press(false)
  await waitFor(() => expect(backend.changes).not.toEqual([]))
  // A second one that is refused says so only after its answer.
  await act(() => new Promise((done) => setTimeout(done, 100)))

  expect(backend.changes).toEqual(onlyEdit(1, "4k7"))
  expect(screen.queryByRole("alert")).toBeNull()
})

test("what is not saved is still there after the browser closed, and can be discarded", async () => {
  await open()
  await user.click(await drawn("R1 10k"))
  await setR1("4k7")
  await drawn("R1 4k7")

  cleanup()
  await open("/projects/p1/schematic", "R1 4k7")
  await user.click(screen.getByRole("button", { name: "More about saving" }))
  await user.click(
    await screen.findByRole("menuitem", { name: "Discard changes" })
  )

  await drawn("R1 10k")
  expect(dot()).toBeNull()
  expect(screen.getByLabelText("Value of R1")).toHaveValue("10k")
  await user.click(screen.getByRole("button", { name: "Undo" }))
  await drawn("R1 4k7")
})

test("undo and redo go through what is not saved, with the buttons and with the keys", async () => {
  await open()
  act(() => backend.setR1("22k"))
  await user.click(await drawn("R1 22k"))
  // A version of somebody else is not undone.
  expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled()
  await setR1("4k7")
  await drawn("R1 4k7")

  await user.click(screen.getByRole("button", { name: "Undo" }))
  await drawn("R1 22k")
  expect(screen.getByLabelText("Value of R1")).toHaveValue("22k")
  await user.click(screen.getByRole("button", { name: "Redo" }))
  await drawn("R1 4k7")

  await user.keyboard("{Control>}z{/Control}")
  await drawn("R1 22k")
  await user.keyboard("{Control>}y{/Control}")
  await drawn("R1 4k7")
  expect(backend.changes).toEqual([])
})

test("what is typed when somebody else changes the value does not count", async () => {
  await open()
  await user.click(await drawn("R1 10k"))
  await user.type(screen.getByLabelText("Value of R1"), "5")

  act(() => backend.setR1("22k"))
  await drawn("R1 22k")

  expect(screen.getByLabelText("Value of R1")).toHaveValue("22k")
})

test("a value that somebody else saved meanwhile waits for a choice, and then goes the chosen way", async () => {
  await open()
  await user.click(await drawn("R1 10k"))
  await setR1("4k7")
  await drawn("R1 4k7")

  act(() => backend.setR1("22k"))
  const choice = await screen.findByRole("group", {
    name: "R1 cannot be saved",
  })
  expect(choice).toHaveTextContent("Saved meanwhile: 22k")
  expect(screen.getByLabelText("Value of R1")).toHaveValue("4k7")
  await drawn("R1 22k")

  // Save says the same, also where the field is not in sight.
  await user.keyboard("{Escape}")
  expect(screen.queryByText("Saved meanwhile: 22k")).not.toBeInTheDocument()
  await user.click(save())
  await user.click(await screen.findByRole("button", { name: "Keep 4k7" }))
  await drawn("R1 4k7")
  expect(backend.changes).toEqual([])

  await user.click(save())
  await waitFor(() => expect(save()).toBeDisabled())
  expect(backend.changes).toEqual(onlyEdit(2, "4k7"))
})

test("choosing for what somebody else saved leaves nothing to save", async () => {
  await open()
  await user.click(await drawn("R1 10k"))
  await setR1("4k7")
  act(() => backend.setR1("22k"))

  await user.click(await screen.findByRole("button", { name: "Use 22k" }))

  expect(screen.getByLabelText("Value of R1")).toHaveValue("22k")
  expect(save()).toBeDisabled()
})

test("what somebody else saved just the same is not unsaved any more", async () => {
  await open()
  await user.click(await drawn("R1 10k"))
  await setR1("22k")
  expect(dot()).toBeInTheDocument()

  act(() => backend.setR1("22k"))

  await waitFor(() => expect(dot()).toBeNull())
  expect(isDrawn("R1 22k")).toBe(true)
})

test("a save that fails says why, and nothing is lost", async () => {
  await open()
  await user.click(await drawn("R1 10k"))
  await setR1("4k7")
  backend.refusal = "That is not possible."

  await user.click(save())

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "That is not possible."
  )
  expect(dot()).toBeInTheDocument()
  await user.click(save())
  await waitFor(() => expect(dot()).toBeNull())
})

test("an old version can be looked at and brought back, but not changed", async () => {
  await open()
  act(() => backend.setR1("22k"))
  await user.click(await drawn("R1 22k"))

  await user.click(section(/Draw it/))
  await drawn("R1 10k")
  expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled()
  expect(screen.getByLabelText("Value of R1")).toHaveAttribute("readonly")

  await user.click(screen.getByRole("button", { name: "Restore" }))
  expect(
    await screen.findByRole("button", { name: /Back to version 1.*current/ })
  ).toBeInTheDocument()
  await waitFor(() =>
    expect(screen.queryByText("Version 1")).not.toBeInTheDocument()
  )
  expect(await drawn("R1 10k")).toBeInTheDocument()
})

test("each side shows its own problems, and the board how it is built", async () => {
  await open()
  expect(section(/Electrical check.*No errors/)).toBeInTheDocument()

  await user.click(screen.getByRole("link", { name: "PCB" }))
  await drawn("R1 10k")
  const problem = "R2.2 does not reach the copper of GND."
  expect(screen.getByText(problem)).toBeInTheDocument()
  expect(screen.getByText("20.5 × 10.0 mm")).toBeInTheDocument()

  // What is closed stays closed, and still says that something is wrong.
  await user.click(section(/Design rule check.*1 error/))
  await waitFor(() =>
    expect(screen.queryByText(problem)).not.toBeInTheDocument()
  )
  cleanup()
  await open("/projects/p1/board")
  expect(screen.queryByText(problem)).not.toBeInTheDocument()
})

test("a footprint that is still to be chosen is told, and the PCB is not said to match", async () => {
  await open()
  expect(screen.getByText("PCB matches the schematic")).toBeInTheDocument()
  cleanup()

  backend.partsWithoutFootprint = ["R2"]
  await open()
  expect(screen.getByText("No footprint chosen yet: R2")).toBeInTheDocument()
  expect(screen.queryByText("PCB matches the schematic")).toBeNull()
  await user.click(
    screen.getByRole("button", { name: /^R2.*1k.*No footprint/ })
  )
  expect(screen.getByText("Not chosen yet")).toBeInTheDocument()

  cleanup()
  await open("/projects/p1/board")
  expect(screen.queryByText("PCB matches the schematic")).toBeNull()
})

test("a component can be found by any word about it", async () => {
  await open()

  await user.type(screen.getByLabelText("Search components"), "1K")
  expect(screen.queryByRole("button", { name: /^R1.*10k/ })).toBeNull()
  await user.click(screen.getByRole("button", { name: /^R2.*1k/ }))

  expect(outlined()).toEqual(["R2"])
})

test("the net names show until somebody hides them", async () => {
  await open()
  const name = () => within(canvas()).queryByText("OUT", { selector: "text" })
  await waitFor(() => expect(name()).toBeInTheDocument())

  await user.click(screen.getByRole("button", { name: "View" }))
  await user.click(await screen.findByRole("checkbox", { name: "Net names" }))

  expect(name()).toBeNull()
})

test("through a faint layer a click reaches what is behind it", async () => {
  await open()
  const reference = (await drawn("R1 10k")).closest("g")!
  expect(reference).not.toHaveClass("pointer-events-none")

  await user.click(screen.getByRole("button", { name: "View" }))
  fireEvent.change(await screen.findByLabelText("Opacity of References"), {
    target: { value: "0.3" },
  })

  expect(reference).toHaveAttribute("opacity", "0.3")
  expect(reference).toHaveClass("pointer-events-none")
})

test("a panel folds away and gets wider, and stays that way", async () => {
  await open()
  const widthOf = () =>
    screen.getByRole("separator", { name: "Width of Components" })
  expect(widthOf()).toHaveAttribute("aria-valuenow", "248")

  act(() => widthOf().focus())
  await user.keyboard("{ArrowRight}{ArrowRight}")
  await user.click(screen.getByRole("button", { name: "Hide Components" }))

  cleanup()
  await open()
  expect(widthOf()).toHaveAttribute("aria-valuenow", "280")
  await user.click(screen.getByRole("button", { name: "Show Components" }))
  expect(screen.queryByRole("button", { name: "Show Components" })).toBeNull()
})
