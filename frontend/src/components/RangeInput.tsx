import { Field } from "@/components/Field"
import { NumberField } from "@/components/NumberField"
import { ValueField } from "@/components/ValueField"
import { exactQuantity, parseQuantity } from "@/components/quantity"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

/** Values from one to another: by a step, a number of points with both ends, or the values themselves. */
export interface Range {
  from: number
  to: number
  /** How far two values are apart. Kept while it goes by points. */
  step: number
  /** How many values there are, from and to included. Null or left out: it goes by step. */
  points?: number | null
  /** With points: each value is the same factor larger than the one before. From is then above 0. */
  isLogarithmic?: boolean
  /** The values themselves. From, to, step and points are then kept to go back to. */
  values?: number[] | null
}

type Spacing = "step" | "points" | "log" | "list"

interface Props {
  /** Such as "Traces": the fields are called "Traces from" and so on. */
  label: string
  value: Range
  unit: string
  isUnsaved: boolean
  onChange: ((range: Range) => void) | null
}

/** How many values a step gives, the first included. */
const countOf = ({ from, to, step }: Range) =>
  step > 0 && to >= from ? Math.floor((to - from) / step + 1e-9) + 1 : 2

const spacingOf = ({ points, isLogarithmic, values }: Range): Spacing =>
  values ? "list" : points == null ? "step" : isLogarithmic ? "log" : "points"

/** The values that it has now, as near as can be: to start a list with. */
function valuesOf(range: Range): number[] {
  const { from, to, points, isLogarithmic } = range
  const count = points ?? countOf(range)
  const at = (k: number) =>
    points == null
      ? from + k * range.step
      : isLogarithmic
        ? from * (to / from) ** (k / (count - 1))
        : from + ((to - from) * k) / (count - 1)
  return Array.from({ length: count }, (_, k) => Number(at(k).toPrecision(12)))
}

/** Numbers apart by commas, each with its own prefix, such as "-40, 25, 125" or "1m, 2.2m". Null when one is not a number. */
function listOf(text: string, unit: string): number[] | null {
  const values = text
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => parseQuantity(part, unit))
  return values.length > 0 && values.every((value) => value !== null)
    ? (values as number[])
    : null
}

/**
 * A range of values to go through: From and To, and then the step between two of them, how many there are as far apart,
 * or how many there are each the same factor apart. Or else the values themselves. 0 to 100 in 3 points is 0, 50 and
 * 100. Going from the one to the other keeps the values as they were, as near as can be.
 */
export function RangeInput({ label, value, unit, isUnsaved, onChange }: Props) {
  const spacing = spacingOf(value)
  const isLog = spacing === "log"
  const number = (
    name: string,
    part: "from" | "to" | "step" | "points",
    own: number,
    ownUnit: string,
    accepts: (value: number) => boolean = () => true
  ) => (
    <Field name={name}>
      <NumberField
        label={`${label} ${part}`}
        value={own}
        unit={ownUnit}
        isUnsaved={isUnsaved}
        accepts={accepts}
        onSet={onChange && ((next) => onChange({ ...value, [part]: next }))}
      />
    </Field>
  )
  function changeSpacing(next: Spacing) {
    const kept = { ...value, values: null, isLogarithmic: false }
    switch (next) {
      case "list":
        return onChange?.({ ...value, values: valuesOf(value) })
      case "step":
        return onChange?.({
          ...kept,
          points: null,
          step:
            value.points == null
              ? value.step
              : Number(
                  ((value.to - value.from) / (value.points - 1)).toPrecision(12)
                ),
        })
      case "points":
        return onChange?.({ ...kept, points: value.points ?? countOf(value) })
      case "log":
        return onChange?.({
          ...kept,
          isLogarithmic: true,
          points: value.points ?? countOf(value),
          // A logarithmic range starts above 0.
          from: value.from > 0 ? value.from : value.to / 1000 || 1,
        })
    }
  }
  return (
    <>
      {spacing !== "list" && (
        <>
          {number(
            "From",
            "from",
            value.from,
            unit,
            (from) => !isLog || from > 0
          )}
          {number("To", "to", value.to, unit)}
        </>
      )}
      <Field name="Spacing">
        <ToggleGroup
          aria-label={`${label} spacing`}
          variant="outline"
          className="w-full"
          disabled={!onChange}
          value={[spacing]}
          onValueChange={([next]) => {
            if (next && next !== spacing) {
              changeSpacing(next as Spacing)
            }
          }}
        >
          <ToggleGroupItem value="step" className="flex-1">
            Step
          </ToggleGroupItem>
          <ToggleGroupItem value="points" className="flex-1">
            Points
          </ToggleGroupItem>
          <ToggleGroupItem
            value="log"
            className="flex-1"
            title="Points that are each the same factor apart"
          >
            Log
          </ToggleGroupItem>
          <ToggleGroupItem
            value="list"
            className="flex-1"
            title="The values themselves"
          >
            List
          </ToggleGroupItem>
        </ToggleGroup>
      </Field>
      {spacing === "list" ? (
        <Field name="Values">
          <ValueField
            label={`${label} values`}
            value={value
              .values!.map((each) => exactQuantity(each, unit))
              .join(", ")}
            isUnsaved={isUnsaved}
            accepts={(text) => listOf(text, unit) !== null}
            onSet={
              onChange &&
              ((text) => onChange({ ...value, values: listOf(text, unit) }))
            }
          />
        </Field>
      ) : spacing === "step" ? (
        number("Step", "step", value.step, unit, (step) => step > 0)
      ) : (
        number(
          "Points",
          "points",
          value.points!,
          "",
          (points) => Number.isInteger(points) && points >= 2
        )
      )}
    </>
  )
}
