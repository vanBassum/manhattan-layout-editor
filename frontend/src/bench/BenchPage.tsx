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
import {
  newPlotter,
  plotReadingsOf,
  removePlotter,
  sampleOf,
  setPlotter,
  withInstrumentRenamed,
  type Plotter,
} from "@/bench/instruments/plotters"
import { PlotterPanel } from "@/bench/instruments/PlotterPanel"
import type { Placement } from "@/bench/layout"
import { RunButton } from "@/bench/RunButton"
import { useStored } from "@/settings/useStored"
import type { CircuitEdit } from "@/viewer/edits"
import { useBenchLayout } from "@/bench/useBenchLayout"
import { useBenchSetup, useOperatingPoint } from "@/bench/useMeasurement"
import { usePlots } from "@/bench/usePlots"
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
const plotterSize = { w: 8, h: 7 }

const noSupplies: Supply[] = []
const noMeters: Meter[] = []
const noPlotters: Plotter[] = []

/**
 * The project on its bench: the circuit, with the instruments that drive it beside it. Run measures it once, and so
 * does every change after that; what was measured is in the schematic and on the instruments.
 */
export function BenchPage() {
  const project = useProject()
  const { id, version, changes, select, draft } = project
  const { data: design, error } = useDesign(id, "schematic", version, changes)
  const { data: setup, error: setupError } = useBenchSetup(id, version, changes)
  // How many times it ran by hand. Zero as long as nothing was measured.
  const [run, setRun] = useState(0)
  const hasRun = run > 0
  // Off at first: the wheel is for what is on the panels, such as the schematic.
  const [wheelZooms, setWheelZooms] = useStored("bench.wheelZooms", false)
  const measured = useOperatingPoint(id, version, changes, hasRun)

  const supplies = setup?.supplies ?? noSupplies
  const meters = setup?.meters ?? noMeters
  const plotters = setup?.plotters ?? noPlotters
  const terminals = setup?.terminals ?? []
  const newcomers = useMemo(
    () => [
      ...supplies.map(({ name }) => ({ id: panelOf(name), ...instrumentSize })),
      ...meters.map(({ name }) => ({ id: meterPanelOf(name), ...meterSize })),
      ...plotters.map(({ name }) => ({
        id: plotterPanelOf(name),
        ...plotterSize,
      })),
    ],
    [supplies, meters, plotters]
  )
  const plotReadings = useMemo(
    () => plotReadingsOf(supplies, meters),
    [supplies, meters]
  )
  const bench = useBenchLayout(id, start, newcomers)

  const measurement = hasRun ? measured.data?.measurement : undefined
  // Not while the last measurement is still shown for a setup that has changed since.
  const readingsNow = measured.isPlaceholderData ? null : measurement?.readings
  const sample = useMemo(
    () => (readingsNow ? sampleOf(readingsNow) : null),
    [readingsNow]
  )
  const plots = usePlots(id, run, sample, plotters, plotReadings)
  const problem =
    measurement && measurement.status !== "valid"
      ? measurement.missing.map(({ message }) => message).join(" ") ||
        measurement.problem
      : null
  const failure = error ?? setupError ?? (hasRun ? measured.error : null)
  // With its own bounds, so that the drawing does not move when the readings come.
  const shown =
    design && hasRun && measured.data
      ? {
          ...design,
          drawing: {
            bounds: design.drawing.bounds,
            items: measured.data.drawing.items,
          },
        }
      : design
  const change =
    draft &&
    ((supply: Supply) => {
      draft.set(version!, setSupply(supply))
      // Whoever adjusts a source wants to see what it does, also before the first run.
      if (!hasRun) setRun(1)
    })
  const taken = [
    ...supplies.map(({ name }) => name),
    ...meters.map(({ name }) => name),
    ...plotters.map(({ name }) => name),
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
          rename(supply.name, to, panelOf, [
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
          rename(meter.name, to, meterPanelOf, [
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
  const plotterItems = plotters.map((plotter): BoardItem => ({
    placement: placementOf(plotterPanelOf(plotter.name)),
    title: `${plotter.name} · Plotter`,
    name: {
      value: plotter.name,
      onRename:
        draft &&
        ((to) =>
          rename(plotter.name, to, plotterPanelOf, [
            removePlotter(plotter.name),
            setPlotter({ ...plotter, name: to }),
          ])),
    },
    icon: <PlotterIcon />,
    onRemove: draft
      ? () => draft.set(version!, removePlotter(plotter.name))
      : undefined,
    content: (
      <PlotterPanel
        plotter={plotter}
        readings={plotReadings}
        samples={plots.samplesOf(plotter.name)}
        onClear={() => plots.clear(plotter.name)}
        onChange={draft && ((next) => draft.set(version!, setPlotter(next)))}
      />
    ),
  }))

  function runOnce() {
    setRun(run + 1)
    // The first run measures by itself.
    if (hasRun) void measured.refetch()
  }

  /**
   * Gives an instrument another name; its panel stays where it is, and plotters go on reading it. In a draft every
   * change stands on its own, so it is the old one taken away and the same one under the new name.
   */
  function rename(
    from: string,
    to: string,
    idOf: (name: string) => string,
    edits: CircuitEdit[]
  ) {
    bench.rename(idOf(from), idOf(to))
    plots.rename(from, to)
    const readers = plotters
      .map((plotter) => ({
        plotter,
        renamed: withInstrumentRenamed(plotter, from, to),
      }))
      .filter(
        ({ plotter, renamed }) =>
          renamed.x !== plotter.x || renamed.y !== plotter.y
      )
    draft?.set(
      version!,
      ...edits,
      ...readers.map(({ renamed }) => setPlotter(renamed))
    )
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
    const plotter = instrument === "Plotter" ? newPlotter(taken) : null
    if (at && plotter)
      bench.put(plotterPanelOf(plotter.name), { ...at, ...plotterSize })
    if (plotter) {
      // An earlier one with this name can have left its points.
      plots.clear(plotter.name)
      draft?.set(version!, setPlotter(plotter))
    }
    if (meter) draft?.set(version!, setMeter(meter))
    if (supply) draft?.set(version!, setSupply(supply))
  }

  return (
    <div className="flex h-full flex-col">
      <HeaderAction>
        <RunButton onRun={runOnce} />
      </HeaderAction>
      <div className="border-b bg-muted p-2">
        <InstrumentBar why={why} onAdd={(instrument) => add(instrument)} />
      </div>
      <div className="min-h-0 flex-1">
        <Board
          items={[schematic, ...sources, ...multimeters, ...plotterItems]}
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
const PlotterIcon = iconOf.Plotter

const isInstrument = (name: string): name is Instrument =>
  (instruments as readonly string[]).includes(name)

const panelOf = (supply: string) => `supply.${supply}`
const meterPanelOf = (meter: string) => `meter.${meter}`
const plotterPanelOf = (plotter: string) => `plotter.${plotter}`
