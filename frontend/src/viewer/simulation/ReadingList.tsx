import { Fragment, type ReactNode } from "react"

import { Field } from "@/viewer/panel/Field"
import { Reading } from "@/viewer/simulation/Reading"
import { textOf, type Thing } from "@/viewer/simulation/readings"

interface Props {
  things: Thing[]
  isFresh: boolean
  /** More about a reading, under it. */
  more?: (name: string) => ReactNode
}

/** Every reading of a part or a net on a line of its own. */
export function ReadingList({ things, isFresh, more }: Props) {
  return things.map(({ group, name, part, readings }) => (
    <Fragment key={`${group} ${name}`}>
      {part !== null && name !== part && (
        <p className="pt-1 font-medium">{name}</p>
      )}
      {readings.map((reading) => (
        <Fragment key={reading.name}>
          <Field name={reading.label} isRight>
            <Reading text={textOf(reading)} isFresh={isFresh} />
          </Field>
          {more?.(reading.name)}
        </Fragment>
      ))}
    </Fragment>
  ))
}
