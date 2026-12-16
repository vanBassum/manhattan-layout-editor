import type { ReactNode } from "react"

import type { Schemas } from "@/api/client"
import { ListButton } from "@/viewer/panel/ListButton"
import { PanelSection } from "@/viewer/panel/PanelSection"
import { SidePanel } from "@/viewer/panel/SidePanel"
import type { Selected, Selection } from "@/viewer/selection"
import { quantity } from "@/viewer/simulation/quantity"
import { Reading } from "@/viewer/simulation/Reading"
import type { Readings } from "@/viewer/simulation/readings"

interface Props {
  status: ReactNode
  /** Undefined as long as nothing was measured. */
  measurement: Schemas["OperatingPointView"] | undefined
  /** Whether the measurement is of the circuit as it is now. */
  isFresh: boolean
  selected: Selected | null
  onSelect: (selection: Selection) => void
}

/** What was measured, or why nothing was. Anything in it can be picked to see it in the drawing. */
export function ReadingsPanel({
  status,
  measurement,
  isFresh,
  selected,
  onSelect,
}: Props) {
  return (
    <SidePanel side="left" title="Readings" badge={status} initialWidth={248}>
      {measurement?.readings ? (
        <Groups
          readings={measurement.readings}
          isFresh={isFresh}
          selected={selected}
          onSelect={onSelect}
        />
      ) : (
        measurement &&
        isFresh && (
          <div className="px-2 py-1.5 text-[13px]">
            {measurement.problem && (
              <p className="px-1.5 py-1 text-destructive">
                {measurement.problem}
              </p>
            )}
            <ul>
              {measurement.missing.map(({ kind, subject, message }) => {
                const selection = selectionOf(kind, subject)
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
      )}
    </SidePanel>
  )
}

/** What a gap is about, if that is something in the drawing. */
function selectionOf(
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

interface Row {
  name: string
  texts: string[]
  selection: Selection
}

function Groups({
  readings,
  isFresh,
  selected,
  onSelect,
}: {
  readings: Readings
  isFresh: boolean
  selected: Selected | null
  onSelect: (selection: Selection) => void
}) {
  const group = (
    id: string,
    title: string,
    rows: Row[],
    isOpenAtFirst = true
  ) =>
    rows.length > 0 && (
      <PanelSection
        id={`readings.${id}`}
        title={title}
        isOpenAtFirst={isOpenAtFirst}
      >
        <ul className="-mx-1.5">
          {rows.map(({ name, texts, selection }) => (
            <li key={name}>
              <ListButton
                aria-current={isSame(selection, selected)}
                onClick={() => onSelect(selection)}
              >
                <span className="min-w-10 flex-1 truncate font-medium">
                  {name}
                </span>
                {texts.map((text, column) => (
                  <span key={column} className="min-w-16 text-right">
                    <Reading text={text} isFresh={isFresh} />
                  </span>
                ))}
              </ListButton>
            </li>
          ))}
        </ul>
      </PanelSection>
    )
  const power = ({ amps, watts }: { amps: number; watts: number }) => [
    quantity(amps, "A"),
    quantity(watts, "W"),
  ]

  return (
    <>
      {group(
        "sources",
        "Sources",
        readings.sources.map((source) => ({
          name: source.net,
          texts: power(source),
          selection: { kind: "net", net: source.net },
        }))
      )}
      {group(
        "transistors",
        "Transistors",
        readings.transistors.map(
          ({ reference, state, collectorAmps, watts }) => ({
            name: reference,
            texts:
              state === "off" ? ["off"] : power({ amps: collectorAmps, watts }),
            selection: { kind: "part", part: reference },
          })
        )
      )}
      {group(
        "diodes",
        "Diodes",
        readings.diodes.map((diode) => ({
          name: diode.reference,
          texts: power(diode),
          selection: { kind: "part", part: diode.reference },
        }))
      )}
      {group(
        "nets",
        "Nets",
        [...readings.nets].sort(namedFirst).map(({ net, volts }) => ({
          name: net,
          texts: [quantity(volts, "V")],
          selection: { kind: "net", net },
        }))
      )}
      {group(
        "resistors",
        "Resistors",
        readings.resistors.map((resistor) => ({
          name: resistor.name,
          texts: power(resistor),
          selection: { kind: "part", part: resistor.name.split(".")[0] },
        })),
        false
      )}
      {group(
        "currentSources",
        "Current sources",
        readings.currentSources.map((source) => ({
          name: source.reference,
          texts: [quantity(source.volts, "V"), quantity(source.watts, "W")],
          selection: { kind: "part", part: source.reference },
        })),
        false
      )}
    </>
  )
}

/** A net without a label is called after one of its pins, such as "Q1.2". The others are worth more. */
const isNamed = ({ net }: { net: string }) => !/\.\w+$/.test(net)
const namedFirst = (a: { net: string }, b: { net: string }) =>
  Number(isNamed(b)) - Number(isNamed(a))

function isSame(selection: Selection, selected: Selected | null) {
  if (selection.kind === "net") {
    return selected?.selection.kind === "net" && selected.net === selection.net
  }
  return selected?.part?.reference === selection.part
}
