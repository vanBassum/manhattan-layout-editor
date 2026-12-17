import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test, vi } from "vitest"

import { SelectMenu } from "@/components/SelectMenu"

const options = [
  { value: "ic1", name: "Ic(Q1)", group: "Transistors" },
  { value: "ic2", name: "Ic(Q2)", group: "Transistors" },
  { value: "r2", name: "I(R2)", group: "Resistors" },
]

async function open() {
  const onChange = vi.fn()
  const user = userEvent.setup()
  render(
    <SelectMenu
      label="Reading"
      value="ic1"
      options={options}
      onChange={onChange}
    />
  )
  await user.click(screen.getByRole("combobox", { name: "Reading: Ic(Q1)" }))
  await screen.findByRole("option", { name: "Ic(Q2)" })
  return { user, onChange }
}

const found = () => screen.queryAllByRole("option").map((o) => o.textContent)

test("typing finds what has it in its name or its group, and Enter takes the first", async () => {
  const { user, onChange } = await open()
  expect(found()).toEqual(["Ic(Q1)", "Ic(Q2)", "I(R2)"])

  await user.keyboard("tran 2")
  expect(found()).toEqual(["Ic(Q2)"])
  await user.keyboard("{Enter}")

  expect(onChange).toHaveBeenCalledExactlyOnceWith("ic2")
})

test("it says so when there is no such thing", async () => {
  const { user } = await open()

  await user.keyboard("xyz")

  expect(found()).toEqual([])
  expect(screen.getByText("Nothing found")).toBeInTheDocument()
})
