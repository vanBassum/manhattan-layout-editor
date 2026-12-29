import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { expect, test, vi } from "vitest"

import { completeName } from "@/components/completion"
import { SmartInput } from "@/components/SmartInput"

const user = userEvent.setup()
const names = ["V1.Voltage", "V2.Voltage", "S1.Value"].map((text) => ({ text }))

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

test("the list comes with typing, or when it is asked for, and Tab then fills nothing in", async () => {
  const { field, onSet } = showFormula()
  await user.click(field)
  expect(options()).toEqual([])
  await user.keyboard("{Control>} {/Control}")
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

test("a field that is only to read has no list", async () => {
  render(
    <SmartInput
      label="Formula"
      value=""
      complete={(text, caret) => completeName(text, caret, names)}
      problemOf={() => null}
      onSet={null}
    />
  )
  await user.click(screen.getByRole("combobox"))
  await user.keyboard("{ArrowDown}")
  expect(options()).toEqual([])
})
