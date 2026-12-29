import { fireEvent, render, screen } from "@testing-library/react"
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

test("every notch of the wheel is a step, also before the value has come back", () => {
  const { field, onSet } = show(1.7e-6, "A")

  fireEvent.wheel(field, { deltaY: -100 })
  fireEvent.wheel(field, { deltaY: -100 })
  fireEvent.wheel(field, { deltaY: 100 })

  expect(onSet.mock.calls).toEqual([[1.8e-6], [1.9e-6], [1.8e-6]])
})

test("the wheel does not go where a value cannot be, and changes nothing that is only to read", () => {
  const onSet = vi.fn()
  const { rerender } = render(
    <NumberField
      label="Value"
      value={1}
      unit="V"
      isUnsaved={false}
      accepts={(value) => value >= 1}
      onSet={onSet}
    />
  )
  fireEvent.wheel(screen.getByRole("textbox"), { deltaY: 100 })
  rerender(
    <NumberField
      label="Value"
      value={1}
      unit="V"
      isUnsaved={false}
      onSet={null}
    />
  )
  fireEvent.wheel(screen.getByRole("textbox"), { deltaY: -100 })

  expect(onSet).not.toHaveBeenCalled()
})
