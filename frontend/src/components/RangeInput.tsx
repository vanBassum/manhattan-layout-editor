import { Field } from "@/components/Field"
import { NumberField } from "@/components/NumberField"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

/** Values from one to another: by a step, or a number of points with both ends. */
export interface Range {
  from: number
  to: number
  /** How far two values are apart. Kept while it goes by points. */
  step: number
  /** How many values there are, from and to included. Null or left out: it goes by step. */
  points?: number | null
}

interface Props {
  /** Such as "X-axis": the fields are called "X-axis from" and so on. */
  label: string
  value: Range
  unit: string
  isUnsaved: boolean
  onChange: ((range: Range) => void) | null
}

/** How many values a step gives, the first included. */
const countOf = ({ from, to, step }: Range) =>
  step > 0 && to >= from ? Math.floor((to - from) / step + 1e-9) + 1 : 2

/**
 * A range of values to go through: From and To, and then either the step between two of them, or how many there are.
 * 0 to 100 in 3 points is 0, 50 and 100. Going from the one to the other keeps the values as they were, as near as can be.
 */
export function RangeInput({ label, value, unit, isUnsaved, onChange }: Props) {
  const isPoints = value.points != null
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
  return (
    <>
      {number("From", "from", value.from, unit)}
      {number("To", "to", value.to, unit)}
      <Field name="Spacing">
        <ToggleGroup
          aria-label={`${label} spacing`}
          variant="outline"
          className="w-full"
          disabled={!onChange}
          value={[isPoints ? "points" : "step"]}
          onValueChange={([next]) => {
            if (!next || (next === "points") === isPoints) {
              return
            }
            onChange?.(
              next === "points"
                ? { ...value, points: countOf(value) }
                : {
                    ...value,
                    points: null,
                    step: Number(
                      (
                        (value.to - value.from) /
                        (value.points! - 1)
                      ).toPrecision(12)
                    ),
                  }
            )
          }}
        >
          <ToggleGroupItem value="step" className="flex-1">
            Step
          </ToggleGroupItem>
          <ToggleGroupItem value="points" className="flex-1">
            Points
          </ToggleGroupItem>
        </ToggleGroup>
      </Field>
      {isPoints
        ? number(
            "Points",
            "points",
            value.points!,
            "",
            (points) => Number.isInteger(points) && points >= 2
          )
        : number("Step", "step", value.step, unit, (step) => step > 0)}
    </>
  )
}
