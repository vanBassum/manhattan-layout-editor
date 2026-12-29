import type { CircuitEdit } from "@/viewer/edits"

/** The environment around the circuit. There is one at most, so it has no name of its own to choose. */
export const environmentTemperature = {
  name: "Environment.Temperature",
  unit: "°C",
}

/** What an environment starts at: the temperature that there is without one. */
export const roomTemperature = 25

/** What {@link isEnvironmentTemperature} is, for who types another one. */
export const temperatureRange = "from −55 to 175 °C"

/** The backend takes no other temperature. */
export const isEnvironmentTemperature = (celsius: number) =>
  celsius >= -55 && celsius <= 175

/**
 * @param celsius Null takes the environment off the bench.
 * @param formula What the temperature follows from, instead of the given one. Empty: the given one.
 */
export const setEnvironment = (
  celsius: number | null,
  formula = ""
): CircuitEdit => ({
  type: "set_temperature",
  celsius,
  formula,
})
