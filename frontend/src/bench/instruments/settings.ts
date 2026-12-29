import { isEnvironmentTemperature } from "@/bench/instruments/environment"
import { parse, type Sample } from "@/bench/instruments/formula"
import type { Supply } from "@/bench/instruments/supplies"
import { targetsOf, type Target } from "@/bench/instruments/sweepers"
import { quantity } from "@/components/quantity"
import { noDraft, withChange, type Change } from "@/drafts/draft"

/** A number that an instrument is set to, or the formula that it follows from. */
export interface Setting extends Target {
  /** Does not count with a formula. */
  value: number
  /** Such as "IC.Current / 10". Empty: it is the value itself. */
  formula: string
  accepts: (value: number) => boolean
}

export interface Environment {
  celsius: number
  formula: string
}

/** Everything on the bench that a formula can name, and that can have one. */
export const settingsOf = (
  supplies: Supply[],
  environment: Environment | null
): Setting[] => [
  ...supplies.flatMap((supply) =>
    targetsOf([supply], false).map((target) => ({
      ...target,
      value: supply.value,
      formula: supply.formula,
      accepts: Number.isFinite,
    }))
  ),
  ...(environment
    ? targetsOf([], true).map((target) => ({
        ...target,
        value: environment.celsius,
        formula: environment.formula,
        accepts: isEnvironmentTemperature,
      }))
    : []),
]

/** What a sweeper sets a setting to, in place of its own value or formula. */
export interface Swept {
  name: string
  value: number
}

export const withSwept = (
  settings: Setting[],
  { name, value }: Swept
): Setting[] =>
  settings.map((setting) =>
    setting.name === name ? { ...setting, value, formula: "" } : setting
  )

export interface Evaluation {
  /** By the name of the setting. Only of those without a problem. */
  values: Sample
  /** Why a setting has no value, by its name. */
  problems: Record<string, string>
}

/** The number of every setting. What a formula names is worked out before it, however long the chain is. */
export function evaluate(settings: Setting[]): Evaluation {
  const names = settings.map(({ name }) => name)
  const byName = new Map(settings.map((setting) => [setting.name, setting]))
  const values: Sample = {}
  const problems: Record<string, string> = {}

  /** @param path The settings that wait for this one, from the first on. */
  function workOut(setting: Setting, path: string[]) {
    const { name, unit, value, formula, accepts } = setting
    if (name in values || name in problems) return
    if (formula === "") {
      values[name] = value
      return
    }
    try {
      const { valueOf, uses } = parse(formula, names, "setting")
      const here = [...path, name]
      for (const used of uses) {
        if (here.includes(used)) {
          const circle = here.slice(here.indexOf(used))
          for (const each of circle) {
            problems[each] =
              `This goes round in a circle: ${[...circle, used].join(" → ")}.`
          }
          return
        }
        workOut(byName.get(used)!, here)
        // It can turn out to be in a circle with what it uses.
        if (name in problems) return
        if (used in problems) throw new Error(`${used} has no value.`)
      }
      const result = valueOf(values)
      if (!Number.isFinite(result)) {
        throw new Error("This has no value, as when it is divided by 0.")
      }
      if (!accepts(result)) {
        throw new Error(
          `This gives ${quantity(result, unit)}, which ${name} cannot be set to.`
        )
      }
      values[name] = result
    } catch (problem) {
      problems[name] = (problem as Error).message
    }
  }

  for (const setting of settings) workOut(setting, [])
  return { values, problems }
}

/** Why a setting cannot have this formula. Null when it can. */
export const problemOfFormula = (
  settings: Setting[],
  name: string,
  formula: string
): string | null =>
  evaluate(
    settings.map((setting) =>
      setting.name === name ? { ...setting, formula } : setting
    )
  ).problems[name] ?? null

export const problemText = (problems: Record<string, string>) =>
  Object.entries(problems)
    .map(([name, problem]) => `${name}: ${problem}`)
    .join(" ")

/**
 * The changes to measure the bench with: every formula is a number in them, as what measures knows no formulas. Throws
 * an error when one has no value.
 * @param settings As they are with these changes.
 */
export function changesToMeasure(
  changes: Change[],
  version: number,
  settings: Setting[],
  swept?: Swept
): Change[] {
  const { values, problems } = evaluate(
    swept ? withSwept(settings, swept) : settings
  )
  if (Object.keys(problems).length > 0) throw new Error(problemText(problems))
  return settings
    .filter(({ name, formula }) => formula !== "" || name === swept?.name)
    .reduce(
      (draft, { name, set }) =>
        withChange(draft, { edit: set(values[name]), madeOn: version }),
      { ...noDraft, changes }
    ).changes
}
