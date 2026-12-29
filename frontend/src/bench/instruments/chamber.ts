import type { CircuitEdit } from "@/viewer/edits"

/** The temperature chamber around the circuit. There is one at most, so it has no name of its own to choose. */
export const chamberTemperature = { name: "Chamber.Temperature", unit: "°C" }

/** What a chamber starts at: the temperature that there is without one. */
export const roomTemperature = 25

/** The backend takes no other temperature. */
export const isChamberTemperature = (celsius: number) =>
  celsius >= -55 && celsius <= 175

/**
 * @param celsius Null takes the chamber off the bench.
 * @param formula What the temperature follows from, instead of the given one. Empty: the given one.
 */
export const setChamber = (
  celsius: number | null,
  formula = ""
): CircuitEdit => ({
  type: "set_temperature",
  celsius,
  formula,
})
