import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { expect, test, vi } from "vitest"

import { completeName } from "@/components/completion"
import { SmartInput } from "@/components/SmartInput"

const user = userEvent.setup()
const names = ["V1.Voltage", "V2.Voltage", "S1.Value"].map((text) => ({ text }))
const colors = ["Red", "Green", "Blue"].map((text) => ({ text }))

/** A field for a formula, where only what ends with a name is one. */
function showFormula(start = "") {
  const onSet = vi.fn()
  function Stateful() {
    const [value, setValue] = useState(start)
    return (
      <>
        <SmartInput
          label="Formula"
          value={value}
          complete={(text, caret) => completeName(text, caret, names)}
          problemOf={(text) =>
            text === "" || /(Voltage|Value)$/.test(text) ? null : "No formula."
          }
          resultOf={(text) => (text === "" ? null : "= 5 V")}
          onSet={(text) => {
            onSet(text)
            setValue(text)
          }}
        />
        <button>Next</button>
      </>
    )
  }
  render(<Stateful />)
  return { field: screen.getByRole("combobox", { name: "Formula" }), onSet }
}
function showChoice(value = "Green") {
  const onSet = vi.fn()
  render(
    <>
      <SmartInput
        label="Color"
        value={value}
        choices={colors}
        problemOf={(text) =>
          colors.some((color) => color.text === text) ? null : "No color."
        }
        onSet={onSet}
      />
      <button>Next</button>
    </>
  )
  return { field: screen.getByRole("combobox", { name: "Color" }), onSet }
}
const options = () =>
  screen.queryAllByRole("option").map(({ textContent }) => textContent)

test("Tab takes the first that fits and stays, and the next Tab goes on", async () => {
  const { field, onSet } = showFormula()
  await user.type(field, "2 * s1")
  expect(options()).toEqual(["S1.Value"])
  // The rest of it is in grey behind what is typed.
  expect(screen.getByText(".Value")).toBeVisible()

  await user.tab()
  expect(field).toHaveValue("2 * S1.Value")
  expect(field).toHaveFocus()
  expect(onSet).not.toHaveBeenCalled()

  await user.tab()
  expect(screen.getByRole("button", { name: "Next" })).toHaveFocus()
  expect(onSet).toHaveBeenCalledExactlyOnceWith("2 * S1.Value")
})

test("Tab through an empty field fills nothing in", async () => {
  const { field, onSet } = showFormula()
  await user.click(field)
  expect(options()).toEqual(names.map(({ text }) => text))

  await user.tab()

  expect(field).toHaveValue("")
  expect(onSet).not.toHaveBeenCalled()
})

test("the arrows go through the list and round, and Enter takes that one", async () => {
  const { field, onSet } = showFormula()
  await user.type(field, "v{ArrowDown}{Enter}")
  expect(field).toHaveValue("V2.Voltage")
  // A formula can go on, so it is not set yet.
  expect(onSet).not.toHaveBeenCalled()
  await user.keyboard("{Enter}")
  expect(onSet).toHaveBeenCalledExactlyOnceWith("V2.Voltage")

  await user.clear(field)
  await user.keyboard("{ArrowUp}{Enter}")
  expect(field).toHaveValue("S1.Value")
})

test("Escape closes the list first, and then gives the old value back", async () => {
  const { field, onSet } = showFormula("V1.Voltage")
  await user.clear(field)
  await user.type(field, "s")
  await user.keyboard("{Escape}")
  expect(options()).toEqual([])
  expect(field).toHaveValue("s")

  await user.keyboard("{Escape}")
  expect(field).toHaveValue("V1.Voltage")
  await user.tab()
  expect(onSet).not.toHaveBeenCalled()
})

test("what is wrong is told while typing, and is not set", async () => {
  const { field, onSet } = showFormula("V1.Voltage")
  expect(field).toHaveAccessibleDescription("= 5 V")
  await user.type(field, " / x")
  expect(field).toBeInvalid()
  expect(field).toHaveAccessibleDescription("No formula.")

  await user.tab()
  expect(onSet).not.toHaveBeenCalled()
  expect(field).toHaveValue("V1.Voltage")
})

test("a choice shows all there is at once, from what it is now, and a press sets it", async () => {
  const { field, onSet } = showChoice()
  await user.click(field)
  expect(options()).toEqual(["Red", "Green", "Blue"])
  expect(screen.getByRole("option", { selected: true })).toHaveTextContent(
    "Green"
  )

  await user.click(screen.getByRole("option", { name: "Blue" }))

  expect(onSet).toHaveBeenCalledExactlyOnceWith("Blue")
  await waitFor(() => expect(options()).toEqual([]))
})

test.each(colors)(
  "$text is chosen by typing its first letters",
  async (color) => {
    const { field, onSet } = showChoice("None")
    await user.click(field)
    await user.keyboard(color.text.slice(0, 2).toLowerCase())
    await user.keyboard("{Enter}")
    expect(onSet).toHaveBeenCalledExactlyOnceWith(color.text)
  }
)

test("one Tab finishes a choice and goes on, and none changes what it was", async () => {
  const { field, onSet } = showChoice()
  await user.tab()
  expect(field).toHaveFocus()
  await user.tab()
  expect(onSet).not.toHaveBeenCalled()

  await user.click(field)
  await user.keyboard("bl")
  await user.tab()
  expect(onSet).toHaveBeenCalledExactlyOnceWith("Blue")
  expect(screen.getByRole("button", { name: "Next" })).toHaveFocus()
})

test("a field that is only to read has no list", async () => {
  render(
    <SmartInput
      label="Color"
      value="Red"
      choices={colors}
      problemOf={() => null}
      onSet={null}
    />
  )
  await user.click(screen.getByRole("combobox"))
  expect(options()).toEqual([])
})
