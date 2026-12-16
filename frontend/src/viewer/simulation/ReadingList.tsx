import { Fragment } from "react"

import { Field } from "@/viewer/panel/Field"
import { PinButton } from "@/viewer/simulation/PinButton"
import { Reading } from "@/viewer/simulation/Reading"
import { textOf, type Thing } from "@/viewer/simulation/readings"
import type { WatchList } from "@/viewer/simulation/useWatchList"

interface Props {
  things: Thing[]
  isFresh: boolean
  watchList: WatchList
}

/** Every reading of a part or a net on a line of its own, to pin. */
export function ReadingList({ things, isFresh, watchList }: Props) {
  return things.map(({ group, name, part, readings }) => (
    <Fragment key={`${group} ${name}`}>
      {part !== null && name !== part && (
        <p className="pt-1 font-medium">{name}</p>
      )}
      {readings.map((reading) => (
        <Field key={reading.name} name={reading.label}>
          <div className="flex items-center justify-between gap-2">
            <Reading text={textOf(reading)} isFresh={isFresh} />
            <PinButton name={reading.name} watchList={watchList} />
          </div>
        </Field>
      ))}
    </Fragment>
  ))
}
