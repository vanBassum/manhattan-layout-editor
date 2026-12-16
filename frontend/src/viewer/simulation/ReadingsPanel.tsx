import { cn } from "cn"
import { Pin } from "lucide-react"
import type { ReactNode } from "react"

import type { Schemas } from "@/api/client"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ListButton } from "@/viewer/panel/ListButton"
import { PanelSection } from "@/viewer/panel/PanelSection"
import { SidePanel } from "@/viewer/panel/SidePanel"
import type { Selected, Selection } from "@/viewer/selection"
import { PinButton, pinned } from "@/viewer/simulation/PinButton"
import { Reading } from "@/viewer/simulation/Reading"
import {
  selectionOf,
  textOf,
  type NamedReading,
  type Thing,
} from "@/viewer/simulation/readings"
import type { WatchList } from "@/viewer/simulation/useWatchList"

interface Props {
  status: ReactNode
  /** Undefined as long as nothing was measured. */
  measured: Schemas["DrawnOperatingPoint"] | undefined
  /** Whether the measurement is of the circuit as it is now. */
  isFresh: boolean
  watchList: WatchList
  selected: Selected | null
  onSelect: (selection: Selection) => void
}

const groups: [group: Schemas["ReadingGroup"], title: string][] = [
  ["sources", "Sources"],
  ["transistors", "Transistors"],
  ["diodes", "Diodes"],
  ["nets", "Nets"],
  ["resistors", "Resistors"],
  ["capacitors", "Capacitors"],
  ["currentSources", "Current sources"],
]

/** What was measured, or why nothing was. Anything in it can be picked to see it in the drawing. */
export function ReadingsPanel({
  status,
  measured,
  isFresh,
  watchList,
  selected,
  onSelect,
}: Props) {
  const things = measured?.things ?? []
  const list = { isFresh, watchList, selected, onSelect }
  return (
    <SidePanel side="left" title="Readings" badge={status} initialWidth={248}>
      <PanelSection id="readings.watch" title="Watch List">
        {watchList.names.length > 0 ? (
          <Watched things={things} {...list} />
        ) : (
          <p className="text-muted-foreground">Nothing pinned</p>
        )}
      </PanelSection>
      {measured && isFresh && things.length === 0 && (
        <Problems measurement={measured.measurement} onSelect={onSelect} />
      )}
      {groups.map(([group, title]) => {
        const rows = things.filter((thing) => thing.group === group)
        return (
          rows.length > 0 && (
            <PanelSection
              key={group}
              id={`readings.${group}`}
              title={title}
              isOpenAtFirst={group === "sources"}
            >
              <ul className="-mx-1.5">
                {[...rows].sort(namedFirst).map((thing) => (
                  <Row
                    key={thing.name}
                    name={thing.name}
                    readings={inBrief(thing)}
                    thing={thing}
                    {...list}
                  >
                    <PinMenu thing={thing} watchList={watchList} />
                  </Row>
                ))}
              </ul>
            </PanelSection>
          )
        )
      })}
    </SidePanel>
  )
}

type ListProps = Pick<Props, "isFresh" | "watchList" | "selected" | "onSelect">

function Watched({ things, ...list }: ListProps & { things: Thing[] }) {
  return (
    <ul className="-mx-1.5">
      {list.watchList.names.map((name) => {
        const thing = things.find(({ readings }) =>
          readings.some((reading) => reading.name === name)
        )
        const reading = thing?.readings.find((other) => other.name === name)
        return (
          <Row
            key={name}
            name={name}
            readings={reading ? [reading] : []}
            thing={thing}
            {...list}
          >
            <PinButton name={name} watchList={list.watchList} />
          </Row>
        )
      })}
    </ul>
  )
}

function Row({
  name,
  readings,
  thing,
  isFresh,
  selected,
  onSelect,
  children,
}: ListProps & {
  name: string
  readings: NamedReading[]
  /** What to select. Undefined when it is not there now. */
  thing: Thing | undefined
  /** To pin it. */
  children: ReactNode
}) {
  const selection = thing && selectionOf(thing)
  return (
    <li className="group/row flex items-center">
      <ListButton
        aria-current={selection && isSame(selection, selected)}
        disabled={!selection}
        onClick={() => selection && onSelect(selection)}
        className="min-w-0 flex-1"
      >
        <span className="min-w-10 flex-1 truncate font-medium">{name}</span>
        {readings.map((reading) => (
          <span key={reading.name} className="min-w-15 text-right">
            <Reading text={textOf(reading)} isFresh={isFresh} />
          </span>
        ))}
        {readings.length === 0 && <Reading text="–" isFresh />}
      </ListButton>
      {children}
    </li>
  )
}

/** Pins a reading of a thing: at once when there is only one, else there is a choice. */
function PinMenu({
  thing: { name, readings },
  watchList,
}: {
  thing: Thing
  watchList: WatchList
}) {
  const isPinned = readings.some((reading) =>
    watchList.names.includes(reading.name)
  )
  // In the way of nothing until somebody is there. A finger is never somewhere before it touches.
  const look = cn(
    !isPinned &&
      "opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 [@media(hover:none)]:opacity-100"
  )
  if (readings.length === 1) {
    return (
      <PinButton
        name={readings[0].name}
        watchList={watchList}
        className={look}
      />
    )
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Pin a reading of ${name}`}
            className={cn(isPinned ? pinned : "text-muted-foreground", look)}
          />
        }
      >
        <Pin className="size-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-32">
        {readings.map((reading) => (
          <DropdownMenuCheckboxItem
            key={reading.name}
            checked={watchList.names.includes(reading.name)}
            onCheckedChange={() => watchList.toggle(reading.name)}
          >
            {reading.name}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** What has to be known or done before there are readings. */
function Problems({
  measurement: { problem, missing },
  onSelect,
}: {
  measurement: Schemas["OperatingPointView"]
  onSelect: (selection: Selection) => void
}) {
  return (
    <div className="px-2 py-1.5 text-[13px]">
      {problem && <p className="px-1.5 py-1 text-destructive">{problem}</p>}
      <ul>
        {missing.map(({ kind, subject, message }) => {
          const selection = subjectOf(kind, subject)
          return (
            <li key={message}>
              <ListButton
                disabled={!selection}
                onClick={() => selection && onSelect(selection)}
              >
                {message}
              </ListButton>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** What a gap is about, if that is something in the drawing. */
function subjectOf(
  kind: Schemas["GapKind"],
  subject: string | null
): Selection | null {
  if (subject === null || kind === "model") {
    return null
  }
  return kind === "source"
    ? { kind: "net", net: subject }
    : { kind: "part", part: subject }
}

/** The readings that fit on one line and say the most. */
function inBrief({ readings }: Thing): NamedReading[] {
  const labelled = (...labels: string[]) =>
    readings.filter(({ label }) => labels.includes(label))
  const isOff = readings.some(({ text }) => text === "off")
  if (isOff) {
    return labelled("State")
  }
  const currentAndPower = labelled("Ic", "Current", "Power")
  return currentAndPower.length > 0 ? currentAndPower : readings
}

/** A net without a label is called after one of its pins, such as "Q1.2". The others are worth more. */
const isNamed = ({ net }: Thing) => net === null || !/\.\w+$/.test(net)
const namedFirst = (a: Thing, b: Thing) =>
  Number(isNamed(b)) - Number(isNamed(a))

function isSame(selection: Selection, selected: Selected | null) {
  if (selection.kind === "net") {
    return selected?.selection.kind === "net" && selected.net === selection.net
  }
  return selected?.part?.reference === selection.part
}
