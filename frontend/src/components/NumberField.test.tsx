import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test, vi } from "vitest"

import { NumberField } from "@/components/NumberField"

function show(value: number, unit: string) {
  const onSet = vi.fn()
  render(
    <NumberField
      label="Value"
      value={value}
      unit={unit}
      isUnsaved={false}
      onSet={onSet}
    />
  )
  return { field: screen.getByRole("textbox", { name: "Value" }), onSet }
}

async function type(field: HTMLElement, text: string) {
  const user = userEvent.setup()
  await user.clear(field)
  await user.type(field, `${text}{Enter}`)
}

test("the prefix goes with the unit, and a number alone is in that unit", async () => {
  const { field, onSet } = show(1000, "Hz")
  expect(field).toHaveValue("1")
  expect(screen.getByText("kHz")).toBeVisible()

  await type(field, "2")
  expect(onSet).toHaveBeenLastCalledWith(2000)

  await type(field, "500 Hz")
  expect(onSet).toHaveBeenLastCalledWith(500)
})

test("volts and peak volts have a prefix too", async () => {
  const { field, onSet } = show(0.5, "Vpk")
  expect(field).toHaveValue("500")
  expect(screen.getByText("mVpk")).toBeVisible()

  await type(field, "2 V")
  expect(onSet).toHaveBeenLastCalledWith(2)
  await type(field, "20m")
  expect(onSet).toHaveBeenLastCalledWith(0.02)
})
