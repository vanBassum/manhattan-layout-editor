import type { CircuitEdit } from "@/drafts/edits"

/** How warm everything around the circuit is. */
export interface Environment {
  celsius: number
  /** What the temperature follows from, instead of the given one. Empty: the given one. */
  formula: string
}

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

/** @param environment Null takes it off the bench. */
export const setEnvironment = (
  environment: Environment | null
): CircuitEdit => ({
  type: "set_environment",
  celsius: environment?.celsius ?? null,
  formula: environment?.formula ?? "",
})
