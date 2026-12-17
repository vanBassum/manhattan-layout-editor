import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { expect, test } from "vitest"

import { chart, open, run } from "@/test/acPage"
import { backend, button, sweep, user } from "@/test/simulationPage"

test("the schematic shows the operating point that the signals are around", async () => {
  await open()
  await user.click(button("Schematic"))

  expect(
    await screen.findByText(/The DC operating point that the small signals/)
  ).toBeVisible()
})

/** Picks a curve halfway, at 1 kHz. */
async function pickHalfway() {
  for (let clientY = 14; clientY < 550; clientY += 10) {
    const at = { clientX: 68 + 0.5 * 664, clientY }
    fireEvent.pointerMove(chart(), at)
    fireEvent.pointerDown(chart(), { ...at, button: 0 })
    fireEvent.pointerUp(chart(), at)
    const show = screen.queryByRole("button", { name: "Show in schematic" })
    if (show) {
      return show
    }
  }
  throw new Error("There is no curve halfway.")
}

const drawing = async () =>
  within(await screen.findByRole("group", { name: "Simulation" }))

test("a point of the graph shows in the schematic, at exactly that frequency and trace", async () => {
  await open()
  await sweep("Temperature")
  await screen.findByText(/× 4 traces/)
  await run()
  await user.click(await pickHalfway())

  // The amplitude, and not the operating point.
  expect(await (await drawing()).findByText("0.7071 V~")).toBeVisible()
  expect((await drawing()).queryByText("1 V")).toBeNull()
  expect(screen.getByText(/^1 kHz, Temperature \d+ °C$/)).toBeVisible()
  expect(screen.getByText("AC amplitudes, with 1 V on IN")).toBeVisible()
  expect(backend.acPoints).toEqual([
    {
      // As the result has it, and not as it reads.
      hertz: 10 * 10 ** (20 / 10),
      trace: expect.any(Number),
      inputs: expect.any(String),
    },
  ])
  const [{ trace }] = backend.acPoints
  expect(screen.getByText(`1 kHz, Temperature ${trace} °C`)).toBeVisible()
  expect(backend.changes).toEqual([])

  // It is still there in the graph.
  await user.click(button("Graph"))
  expect(chart().querySelector("[data-picked]")).not.toBeNull()
  await user.click(button("Schematic"))
  await user.click(button("Back to the operating point"))
  expect(await (await drawing()).findByText("1 V")).toBeVisible()
})

test("a part and a wire tell the phase too, with a small Bode plot", async () => {
  await open()
  await run()
  await user.click(await pickHalfway())
  await user.click(await (await drawing()).findByText("R1 10k"))

  const part = screen.getByRole("region", { name: "Probe on R1" })
  expect(part).toHaveTextContent("Current707.11 µA ∠ 45 °")
  const bode = within(part).getByRole("img", {
    name: "I(R1) against Frequency",
  })
  expect(bode.querySelector("circle")).not.toBeNull()
  expect(bode.querySelector("[data-phase]")).not.toBeNull()
  expect(part).toHaveTextContent("10 HzFrequency100 kHz")

  const group = await screen.findByRole("group", {
    name: "Simulation",
  })
  await user.click(group.querySelector("[data-wire] path")!)
  const wire = screen.getByRole("region", { name: "Probe on OUT" })
  expect(wire).toHaveTextContent("Voltage707.11 mV ∠ -45 °")
  // The other way around than in the part, so it says which way.
  expect(wire).toHaveTextContent("Current707.11 µA ∠ -135 ° into R1")
  expect(within(wire).getAllByRole("img")).toHaveLength(2)

  // At rest there is no phase, and no Bode plot.
  await user.click(button("Back to the operating point"))
  await waitFor(() => expect(part).toHaveTextContent("Current1 mA"))
  expect(within(part).queryByRole("img")).toBeNull()
})

test("a point of an old result is let go", async () => {
  await open()
  await run()
  await user.click(await pickHalfway())
  await (await drawing()).findByText("0.7071 V~")

  const field = screen.getByRole("textbox", { name: "Voltage of IN" })
  await user.clear(field)
  await user.type(field, "22{Enter}")

  expect(await (await drawing()).findByText("2 V")).toBeVisible()
  expect(
    screen.getByText(/The DC operating point that the small signals/)
  ).toBeVisible()
  expect((await drawing()).queryByText("0.7071 V~")).toBeNull()
  expect(backend.acPoints).toHaveLength(1)
})
