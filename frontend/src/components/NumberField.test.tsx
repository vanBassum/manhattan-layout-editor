import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, expect, test, vi } from "vitest"

import { NumberField } from "@/components/NumberField"
import { scrollResolutions } from "@/components/scrollResolution"

beforeEach(() => localStorage.clear())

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

  expect(onSet.mock.calls).toEqual([[2e-6], [5e-6], [2e-6]])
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

test.each(scrollResolutions)(
  "with $name the wheel stops at every value of $series.name, up and down again",
  ({ id, series: { stops } }) => {
    localStorage.setItem("manhattan.scrollResolution", JSON.stringify(id))
    const { field, onSet } = show(1, "V")
    const setTo = () => onSet.mock.calls.map(([value]) => value as number)

    stops.forEach(() => fireEvent.wheel(field, { deltaY: -100 }))
    expect(setTo()).toEqual([...stops.slice(1), 10])

    onSet.mockClear()
    stops.forEach(() => fireEvent.wheel(field, { deltaY: 100 }))
    expect(setTo()).toEqual([...stops].reverse())
  }
)

test("the wheel goes past what cannot be the value, such as 2.2 for a whole number", () => {
  localStorage.setItem("manhattan.scrollResolution", '"extraFine"')
  const onSet = vi.fn()
  render(
    <NumberField
      label="Value"
      value={2}
      unit=""
      isUnsaved={false}
      accepts={Number.isInteger}
      onSet={onSet}
    />
  )

  fireEvent.wheel(screen.getByRole("textbox"), { deltaY: -100 })

  expect(onSet).toHaveBeenCalledExactlyOnceWith(3)
})
