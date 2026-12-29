import {
  environmentTemperature,
  isEnvironmentTemperature,
  setEnvironment,
} from "@/bench/instruments/environment"
import {
  suggestionsOf,
  type Formulas,
  type Outcome,
} from "@/bench/instruments/formulas"
import { parse, unitProblem, type Sample } from "@/bench/instruments/formula"
import { modeOf, setSupply, type Supply } from "@/bench/instruments/supplies"
import {
  isPointCount,
  unitOfSweeper,
  valueNameOf,
  type Sweeper,
} from "@/bench/instruments/sweepers"
import { nameOf } from "@/bench/instruments/units"
import { quantity } from "@/components/quantity"
import { noDraft, withChange, type Change } from "@/drafts/draft"
import type { CircuitEdit } from "@/viewer/edits"

/** A number that an instrument is set to, or the formula that it follows from. */
export interface Setting {
  /** What a formula calls it, such as "IB.Current". */
  name: string
  unit: string
  /** Does not count with a formula. */
  value: number
  /** Such as "IC.Current / 10". Empty: it is the value itself. */
  formula: string
  accepts: (value: number) => boolean
  /** What has to have a value too before this has one, besides what its formula names. */
  needs?: string[]
  /** The edit that gives it a value. Null when what measures does not know it. */
  set: ((value: number) => CircuitEdit) | null
}

export interface Environment {
  celsius: number
  formula: string
}

/** The setting of a source: what it keeps. */
export const settingOfSupply = (supply: Supply): string =>
  `${supply.name}.${modeOf(supply.kind).name}`

const startOf = (sweeper: string) => `${sweeper}.Start`
const endOf = (sweeper: string) => `${sweeper}.End`
const pointsOf = (sweeper: string) => `${sweeper}.Points`

/** The settings of a sweeper, and its value: that is its start while it does not run. */
function settingsOfSweeper(sweeper: Sweeper): Setting[] {
  const { name } = sweeper
  const unit = unitOfSweeper(sweeper)
  const start: Setting = {
    name: startOf(name),
    unit,
    value: sweeper.start,
    formula: sweeper.startFormula,
    accepts: Number.isFinite,
    set: null,
  }
  const end: Setting = {
    ...start,
    name: endOf(name),
    value: sweeper.end,
    formula: sweeper.endFormula,
  }
  const points: Setting = {
    ...start,
    name: pointsOf(name),
    unit: "",
    value: sweeper.points,
    formula: sweeper.pointsFormula,
    accepts: isPointCount,
  }
  // A series has as many points as it has values, so the number does not count then.
  const others = sweeper.series ? [end] : [end, points]
  return [
    {
      ...start,
      name: valueNameOf(name),
      formula: start.name,
      needs: others.map(({ name }) => name),
    },
    start,
    ...others,
  ]
}

/** The sweeper with the numbers that its formulas give. Null when one of them has no value. */
export function sweeperNow(
  sweeper: Sweeper,
  { values }: Evaluation
): Sweeper | null {
  const { name } = sweeper
  const [start, end, points] = [startOf(name), endOf(name), pointsOf(name)]
  // A series does not count its points.
  const needed = sweeper.series ? [start, end] : [start, end, points]
  if (!needed.every((name) => name in values)) return null
  return {
    ...sweeper,
    start: values[start],
    end: values[end],
    points: sweeper.series ? sweeper.points : values[points],
  }
}

/** What the fields of a sweeper have to know of the other settings. */
export const formulasForSweeper = (settings: Setting[], sweeper: string) => ({
  start: formulasFor(settings, startOf(sweeper)),
  end: formulasFor(settings, endOf(sweeper)),
  points: formulasFor(settings, pointsOf(sweeper)),
})

/** Everything on the bench that a formula can name. */
export const settingsOf = (
  supplies: Supply[],
  environment: Environment | null,
  sweepers: Sweeper[]
): Setting[] => [
  ...supplies.map((supply) => ({
    name: settingOfSupply(supply),
    unit: modeOf(supply.kind).unit,
    value: supply.value,
    formula: supply.formula,
    accepts: Number.isFinite,
    set: (value: number) => setSupply({ ...supply, value, formula: "" }),
  })),
  ...(environment
    ? [
        {
          ...environmentTemperature,
          value: environment.celsius,
          formula: environment.formula,
          accepts: isEnvironmentTemperature,
          set: (value: number) => setEnvironment(value),
        },
      ]
    : []),
  ...sweepers.flatMap(settingsOfSweeper),
]

/** Where a sweeper is while it runs. */
export interface Swept {
  /** Such as "S1.Value". */
  name: string
  value: number
}

export const withSwept = (
  settings: Setting[],
  { name, value }: Swept
): Setting[] =>
  settings.map((setting) =>
    setting.name === name
      ? { ...setting, value, formula: "", needs: [] }
      : setting
  )

export interface Evaluation {
  /** By the name of the setting. Only of those without a problem. */
  values: Sample
  /** What the formula of a setting is in by itself, by the name of the setting. Empty for a plain number. */
  units: Record<string, string>
  /** Why a setting has no value, by its name. */
  problems: Record<string, string>
  /** What the formula of a setting names, by the name of the setting. */
  uses: Record<string, Set<string>>
}

/** The number of every setting. What a formula names is worked out before it, however long the chain is. */
export function evaluate(settings: Setting[]): Evaluation {
  const byName = new Map(settings.map((setting) => [setting.name, setting]))
  const values: Sample = {}
  const units: Record<string, string> = {}
  const problems: Record<string, string> = {}
  const allUses: Record<string, Set<string>> = {}

  /** @param path The settings that wait for this one, from the first on. */
  function workOut(setting: Setting, path: string[]) {
    const { name, unit, value, formula, accepts, needs = [] } = setting
    if (name in values || name in problems) return
    if (formula === "") {
      values[name] = value
      return
    }
    try {
      const { valueOf, unit: given, uses } = parse(formula, settings, "setting")
      for (const need of needs) uses.add(need)
      allUses[name] = uses
      units[name] = nameOf(given)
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
      const wrongUnit = unitProblem(given, unit)
      if (wrongUnit !== null) throw new Error(wrongUnit)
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
  return { values, units, problems, uses: allUses }
}

/** Whether a formula names this setting. */
export const isUsed = ({ uses }: Evaluation, name: string) =>
  Object.values(uses).some((used) => used.has(name))

/** What a setting would be with this formula. */
export function outcomeOf(
  settings: Setting[],
  name: string,
  formula: string
): Outcome {
  const { values, units, problems } = evaluate(
    settings.map((setting) =>
      setting.name === name ? { ...setting, formula } : setting
    )
  )
  return {
    value: values[name] ?? null,
    unit: units[name] ?? "",
    problem: problems[name] ?? null,
  }
}

/** What the formula of a setting can name: not itself, nor what follows from it, as that goes round in a circle. */
function namesFor(settings: Setting[], name: string, { uses }: Evaluation) {
  const following = new Set([name])
  const isFollowing = (other: Setting) =>
    [...(uses[other.name] ?? [])].some((used) => following.has(used))
  // Until a round finds no more: what follows can be before what it follows from.
  let before
  do {
    before = following.size
    for (const other of settings) {
      if (isFollowing(other)) following.add(other.name)
    }
  } while (following.size > before)
  return settings.filter((other) => !following.has(other.name))
}

/** What the field of a setting has to know of the others. */
export function formulasFor(settings: Setting[], name: string): Formulas {
  const now = evaluate(settings)
  return {
    names: suggestionsOf(
      namesFor(settings, name, now).map(({ name, unit }) => ({
        name,
        detail: name in now.values ? quantity(now.values[name], unit) : unit,
      }))
    ),
    workOut: (formula) => outcomeOf(settings, name, formula),
  }
}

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
    .flatMap(({ name, formula, set }) =>
      formula !== "" && set ? [set(values[name])] : []
    )
    .reduce((draft, edit) => withChange(draft, { edit, madeOn: version }), {
      ...noDraft,
      changes,
    }).changes
}
