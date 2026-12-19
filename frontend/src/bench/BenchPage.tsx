import { useMemo, useState } from "react"

import { Board, type BoardItem } from "@/bench/Board"
import {
  InstrumentBar,
  iconOf,
  instrumentType,
} from "@/bench/instruments/InstrumentBar"
import {
  instruments,
  newSupply,
  removeSupply,
  type Instrument,
  setSupply,
  type Supply,
} from "@/bench/instruments/supplies"
import { SupplyPanel } from "@/bench/instruments/SupplyPanel"
import { MeterPanel } from "@/bench/instruments/MeterPanel"
import {
  newMeter,
  removeMeter,
  setMeter,
  type Meter,
} from "@/bench/instruments/meters"
import type { Placement } from "@/bench/layout"
import { RunButton } from "@/bench/RunButton"
import { useStored } from "@/settings/useStored"
import type { CircuitEdit } from "@/viewer/edits"
import { useBenchLayout } from "@/bench/useBenchLayout"
import { useBenchSetup, useOperatingPoint } from "@/bench/useMeasurement"
import { HeaderAction } from "@/shell/HeaderAction"
import { SchematicIcon } from "@/shell/SchematicIcon"
import { DrawingArea } from "@/viewer/DrawingArea"
import { ErrorBar } from "@/viewer/ErrorBar"
import { VersionMessages } from "@/viewer/ProjectLayout"
import { findSelected } from "@/viewer/selection"
import { useDesign } from "@/viewer/useDesign"
import { useProject } from "@/viewer/useProject"

/** Where the panels stand on a bench that was never changed: the circuit on the left, room for instruments beside it. */
const start: Placement[] = [{ id: "schematic", x: 0, y: 0, w: 14, h: 10 }]

/** How large an instrument is when it comes on the bench, in cells. */
const instrumentSize = { w: 5, h: 4 }
const meterSize = { w: 4, h: 3 }

const noSupplies: Supply[] = []
const noMeters: Meter[] = []

/**
 * The project on its bench: the circuit, with the instruments that drive it beside it. While it runs, every change is
 * measured again, and what was measured is in the schematic and on the instruments.
 */
export function BenchPage() {
  const project = useProject()
  const { id, version, changes, select, draft } = project
  const { data: design, error } = useDesign(id, "schematic", version, changes)
  const { data: setup, error: setupError } = useBenchSetup(id, version, changes)
  const [isRunning, setIsRunning] = useState(false)
  // Off at first: the wheel is for what is on the panels, such as the schematic.
  const [wheelZooms, setWheelZooms] = useStored("bench.wheelZooms", false)
  const measured = useOperatingPoint(id, version, changes, isRunning)

  const supplies = setup?.supplies ?? noSupplies
  const meters = setup?.meters ?? noMeters
  const terminals = setup?.terminals ?? []
  const newcomers = useMemo(
    () => [
      ...supplies.map(({ name }) => ({ id: panelOf(name), ...instrumentSize })),
      ...meters.map(({ name }) => ({ id: meterPanelOf(name), ...meterSize })),
    ],
    [supplies, meters]
  )
  const bench = useBenchLayout(id, start, newcomers)

  const measurement = isRunning ? measured.data?.measurement : undefined
  const problem =
    measurement && measurement.status !== "valid"
      ? measurement.missing.map(({ message }) => message).join(" ") ||
        measurement.problem
      : null
  const failure = error ?? setupError ?? (isRunning ? measured.error : null)
  // With its own bounds, so that the drawing does not move when the readings come.
  const shown =
    design && isRunning && measured.data
      ? {
          ...design,
          drawing: {
            bounds: design.drawing.bounds,
            items: measured.data.drawing.items,
          },
        }
      : design
  const change =
    draft && ((supply: Supply) => draft.set(version!, setSupply(supply)))
  const taken = [
    ...supplies.map(({ name }) => name),
    ...meters.map(({ name }) => name),
    ...(design?.parts.map(({ reference }) => reference) ?? []),
  ]

  const schematic: BoardItem = {
    placement: bench.layout[0],
    title: "Schematic",
    zoomsAlong: true,
    icon: <SchematicIcon />,
    content: (
      <DrawingArea
        projectId={id}
        name="simulation"
        design={shown}
        selected={shown ? findSelected(shown, project.selection) : null}
        onSelect={select}
        undo={project.undo}
        redo={project.redo}
        hasToolbar={false}
      >
        <VersionMessages project={project} />
        {failure && <ErrorBar message={failure.message} />}
        {problem && <ErrorBar message={problem} />}
      </DrawingArea>
    ),
  }
  const placementOf = (id: string) =>
    bench.layout.find((placement) => placement.id === id)!
  const sources = supplies.map((supply): BoardItem => ({
    placement: placementOf(panelOf(supply.name)),
    title: `${supply.name} · DC Source`,
    name: {
      value: supply.name,
      onRename:
        draft &&
        ((to) =>
          rename(panelOf(supply.name), panelOf(to), [
            removeSupply(supply.name),
            setSupply({ ...supply, name: to }),
          ])),
    },
    icon: <DcSourceIcon />,
    onRemove: draft
      ? () => draft.set(version!, removeSupply(supply.name))
      : undefined,
    content: (
      <SupplyPanel
        supply={supply}
        terminals={terminals}
        reading={
          measurement?.readings?.supplies.find(
            ({ name }) => name === supply.name
          ) ?? null
        }
        isUnsaved={draft?.pendingOf(setSupply(supply)) !== undefined}
        onChange={change}
      />
    ),
  }))
  const multimeters = meters.map((meter): BoardItem => ({
    placement: placementOf(meterPanelOf(meter.name)),
    title: `${meter.name} · Multimeter`,
    name: {
      value: meter.name,
      onRename:
        draft &&
        ((to) =>
          rename(meterPanelOf(meter.name), meterPanelOf(to), [
            removeMeter(meter.name),
            setMeter({ ...meter, name: to }),
          ])),
    },
    icon: <MultimeterIcon />,
    onRemove: draft
      ? () => draft.set(version!, removeMeter(meter.name))
      : undefined,
    content: (
      <MeterPanel
        meter={meter}
        terminals={terminals}
        reading={
          measurement?.readings?.meters.find(
            ({ name }) => name === meter.name
          ) ?? null
        }
        onChange={draft && ((next) => draft.set(version!, setMeter(next)))}
      />
    ),
  }))

  /**
   * Gives an instrument another name; its panel stays where it is. In a draft every change stands on its own, so it is
   * the old one taken away and the same one under the new name.
   */
  function rename(from: string, to: string, edits: CircuitEdit[]) {
    bench.rename(from, to)
    for (const edit of edits) draft?.set(version!, edit)
  }
  const why = !draft
    ? "An older version cannot be changed."
    : terminals.length < 2
      ? "Put two terminals in the schematic first."
      : null
  /** Puts an instrument on the bench: at a cell when it was dropped there, else at the first free place. */
  function add(instrument: Instrument, at?: { x: number; y: number }) {
    if (why) return
    const meter =
      instrument === "Multimeter" ? newMeter(taken, terminals) : null
    const supply =
      instrument === "DC Source" ? newSupply(taken, terminals) : null
    if (at && meter)
      bench.put(meterPanelOf(meter.name), { ...at, ...meterSize })
    if (at && supply)
      bench.put(panelOf(supply.name), { ...at, ...instrumentSize })
    if (meter) draft?.set(version!, setMeter(meter))
    if (supply) draft?.set(version!, setSupply(supply))
  }

  return (
    <div className="flex h-full flex-col">
      <HeaderAction>
        <RunButton
          isRunning={isRunning}
          onToggle={() => setIsRunning((now) => !now)}
        />
      </HeaderAction>
      <div className="border-b bg-muted p-2">
        <InstrumentBar why={why} onAdd={(instrument) => add(instrument)} />
      </div>
      <div className="min-h-0 flex-1">
        <Board
          items={[schematic, ...sources, ...multimeters]}
          maximizedId={bench.maximizedId}
          onPlace={bench.move}
          onToggleMaximized={bench.toggleMaximized}
          view={bench.view}
          onView={bench.changeView}
          wheelZooms={wheelZooms}
          onToggleWheel={() => setWheelZooms((now) => !now)}
          onDrop={(data, at) => {
            const instrument = data.getData(instrumentType)
            if (isInstrument(instrument)) add(instrument, at)
          }}
        />
      </div>
    </div>
  )
}

const DcSourceIcon = iconOf["DC Source"]
const MultimeterIcon = iconOf.Multimeter

const isInstrument = (name: string): name is Instrument =>
  (instruments as readonly string[]).includes(name)

const panelOf = (supply: string) => `supply.${supply}`
const meterPanelOf = (meter: string) => `meter.${meter}`
