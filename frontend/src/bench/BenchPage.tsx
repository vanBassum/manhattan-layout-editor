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
import { EnvironmentPanel } from "@/bench/instruments/EnvironmentPanel"
import {
  environmentTemperature,
  roomTemperature,
  setEnvironment,
} from "@/bench/instruments/environment"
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
import {
  newSweeper,
  problemOf,
  removeSweeper,
  setSweeper,
  valueNameOf,
  withFormulasRenamed,
  type Sweeper,
} from "@/bench/instruments/sweepers"
import { SweeperPanel } from "@/bench/instruments/SweeperPanel"
import { withInstrumentRenamedIn } from "@/bench/instruments/formula"
import {
  changesToMeasure,
  evaluate,
  formulasFor,
  formulasForSweeper,
  isUsed,
  problemText,
  settingOfSupply,
  settingsOf,
  sweeperNow,
  withSwept,
} from "@/bench/instruments/settings"
import type { Placement } from "@/bench/layout"
import { RunControls } from "@/bench/RunControls"
import { useStored } from "@/settings/useStored"
import type { CircuitEdit } from "@/viewer/edits"
import { useBenchLayout } from "@/bench/useBenchLayout"
import { useBenchSetup, useOperatingPoint } from "@/bench/useMeasurement"
import { usePlots } from "@/bench/usePlots"
import { useSweep } from "@/bench/useSweep"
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
const sweeperSize = { w: 5, h: 5 }
const environmentSize = { w: 5, h: 3 }

const noSupplies: Supply[] = []
const noMeters: Meter[] = []
const noPlotters: Plotter[] = []
const noSweepers: Sweeper[] = []

/**
 * The project on its bench: the circuit, with the instruments that drive it beside it. Run measures it once, and so
 * does every change after that; what was measured is in the schematic and on the instruments.
 */
export function BenchPage() {
  const project = useProject()
  const { id, version, changes, select, draft } = project
  const { data: design, error } = useDesign(id, "schematic", version, changes)
  const {
    data: setup,
    error: setupError,
    isPlaceholderData: isOldSetup,
  } = useBenchSetup(id, version, changes)
  // How many times it ran by hand. Zero as long as nothing was measured.
  const [run, setRun] = useState(0)
  // After a sweep the instruments read what they are set to. That is no run, so the plotters get no point for it.
  const [hasSwept, setHasSwept] = useState(false)
  const hasRun = run > 0 || hasSwept
  // Off at first: the wheel is for what is on the panels, such as the schematic.
  const [wheelZooms, setWheelZooms] = useStored("bench.wheelZooms", false)

  const supplies = setup?.supplies ?? noSupplies
  const meters = setup?.meters ?? noMeters
  const plotters = setup?.plotters ?? noPlotters
  const sweepers = setup?.sweepers ?? noSweepers
  const environment = useMemo(
    () =>
      setup?.hasEnvironment
        ? { celsius: setup.temperature, formula: setup.environmentFormula }
        : null,
    [setup]
  )
  const hasEnvironment = environment !== null
  const terminals = setup?.terminals ?? []
  const newcomers = useMemo(
    () => [
      ...supplies.map(({ name }) => ({ id: panelOf(name), ...instrumentSize })),
      ...meters.map(({ name }) => ({ id: meterPanelOf(name), ...meterSize })),
      ...plotters.map(({ name }) => ({
        id: plotterPanelOf(name),
        ...plotterSize,
      })),
      ...sweepers.map(({ name }) => ({
        id: sweeperPanelOf(name),
        ...sweeperSize,
      })),
      ...(hasEnvironment ? [{ id: environmentPanel, ...environmentSize }] : []),
    ],
    [supplies, meters, plotters, sweepers, hasEnvironment]
  )
  const plotReadings = useMemo(
    () => plotReadingsOf(supplies, meters, hasEnvironment, sweepers),
    [supplies, meters, hasEnvironment, sweepers]
  )
  const settings = useMemo(
    () => settingsOf(supplies, environment, sweepers),
    [supplies, environment, sweepers]
  )
  const bench = useBenchLayout(id, start, newcomers)

  const evaluation = useMemo(() => evaluate(settings), [settings])
  const { problems } = evaluation
  const hasProblem = Object.keys(problems).length > 0
  // The settings of before say nothing about these changes: a formula would give its old value.
  const isSettled = setup !== undefined && !isOldSetup
  const canMeasure = isSettled && !hasProblem
  const toMeasure = useMemo(
    () =>
      canMeasure ? changesToMeasure(changes, version!, settings) : changes,
    [canMeasure, changes, version, settings]
  )
  const measured = useOperatingPoint(
    id,
    version,
    toMeasure,
    hasRun && canMeasure
  )
  const atRest = hasRun && !hasProblem ? measured.data : undefined
  // Not while the last measurement is still shown for a setup that has changed since.
  const now = measured.isPlaceholderData ? undefined : atRest?.measurement
  const sample = useMemo(
    () =>
      now?.readings
        ? sampleOf(
            now.readings,
            now.temperature,
            Object.fromEntries(
              sweepers
                .map(({ name }) => valueNameOf(name))
                .map((name) => [name, evaluation.values[name]])
            )
          )
        : null,
    [now, sweepers, evaluation]
  )
  const plots = usePlots(
    id,
    run,
    run > 0 ? sample : null,
    plotters,
    plotReadings
  )
  const sweep = useSweep(id, {
    version,
    changes,
    settings,
    isSettled,
    onSample: plots.record,
  })
  const settingsNow = sweep.running
    ? withSwept(settings, {
        name: valueNameOf(sweep.running.sweeper),
        value: sweep.running.progress.value,
      })
    : settings
  // While a sweeper runs, everything shows the step that it is at.
  const result = sweep.running?.measured ?? atRest
  const measurement = result?.measurement
  const problem =
    measurement && measurement.status !== "valid"
      ? measurement.missing.map(({ message }) => message).join(" ") ||
        measurement.problem
      : null
  const failure = error ?? setupError ?? (hasRun ? measured.error : null)
  // With its own bounds, so that the drawing does not move when the readings come.
  const shown =
    design && result
      ? {
          ...design,
          drawing: {
            bounds: design.drawing.bounds,
            items: result.drawing.items,
          },
        }
      : design
  /** Whoever adjusts what drives the circuit wants to see what it does, also before the first run. */
  const adjust =
    draft &&
    ((edit: CircuitEdit) => {
      draft.set(version!, edit)
      if (run === 0) setRun(1)
    })

  const taken = [
    ...supplies.map(({ name }) => name),
    ...meters.map(({ name }) => name),
    ...plotters.map(({ name }) => name),
    ...sweepers.map(({ name }) => name),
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
        {!plots.isStored && (
          <ErrorBar message="The browser has no room left to keep the points of the plotters. They are gone when the page loads again; clear them to make room." />
        )}
        {problem && <ErrorBar message={problem} />}
        {hasRun && hasProblem && (
          <ErrorBar message={`Nothing is measured. ${problemText(problems)}`} />
        )}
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
      taken,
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
        formulas={formulasFor(settingsNow, settingOfSupply(supply))}
        onChange={adjust && ((next) => adjust(setSupply(next)))}
      />
    ),
  }))
  const multimeters = meters.map((meter): BoardItem => ({
    placement: placementOf(meterPanelOf(meter.name)),
    title: `${meter.name} · Multimeter`,
    name: {
      value: meter.name,
      taken,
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
      taken,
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

        onChange={draft && ((next) => draft.set(version!, setPlotter(next)))}
      />
    ),
  }))

  const sweeperItems = sweepers.map((sweeper): BoardItem => ({
    placement: placementOf(sweeperPanelOf(sweeper.name)),
    title: `${sweeper.name} · Sweeper`,
    name: {
      value: sweeper.name,
      taken,
      onRename:
        draft &&
        ((to) =>
          rename(sweeper.name, to, sweeperPanelOf, [
            removeSweeper(sweeper.name),
            setSweeper({
              ...withFormulasRenamed(sweeper, sweeper.name, to),
              name: to,
            }),
          ])),
    },
    icon: <SweeperIcon />,
    onRemove: draft
      ? () => {
          if (sweep.running?.sweeper === sweeper.name) sweep.stop()
          draft.set(version!, removeSweeper(sweeper.name))
        }
      : undefined,
    content: (
      <SweeperPanel
        sweeper={sweeper}
        now={sweeperNow(sweeper, evaluation)}
        formulas={formulasForSweeper(settingsNow, sweeper.name)}
        isUsed={isUsed(evaluation, valueNameOf(sweeper.name))}
        progress={
          sweep.running?.sweeper === sweeper.name
            ? sweep.running.progress
            : null
        }
        failure={sweep.failureOf(sweeper.name)}
        onChange={draft && ((next) => draft.set(version!, setSweeper(next)))}
      />
    ),
  }))

  const environmentItems = !environment
    ? []
    : [
        {
          placement: placementOf(environmentPanel),
          title: "Environment",
          icon: <EnvironmentIcon />,
          onRemove: draft
            ? () => draft.set(version!, setEnvironment(null))
            : undefined,
          content: (
            <EnvironmentPanel
              environment={environment}
              formulas={formulasFor(settingsNow, environmentTemperature.name)}
              reading={measurement?.readings ? measurement.temperature : null}
              isUnsaved={draft?.pendingOf(setEnvironment(null)) !== undefined}

              onChange={
                adjust &&
                (({ celsius, formula }) =>
                  adjust(setEnvironment(celsius, formula)))
              }
            />
          ),
        } satisfies BoardItem,
      ]

  /** Along the sweeper when a formula uses it; without one, once as it is set. */
  function runBench() {
    const ready = sweepers
      .filter(({ name }) => isUsed(evaluation, valueNameOf(name)))
      .map((sweeper) => sweeperNow(sweeper, evaluation))
      .find((sweeper) => sweeper !== null && problemOf(sweeper) === null)
    if (ready) {
      void sweep.run(ready).then(() => setHasSwept(true))
      return
    }
    setRun(run + 1)
    // The first run measures by itself.
    if (hasRun && canMeasure) void measured.refetch()
  }

  /**
   * Gives an instrument another name; its panel stays where it is, plotters go on reading it and formulas go on naming
   * it. A sweep that runs stops, as it knows the old name. In a draft every change stands on its own, so it is the old
   * one taken away and the same one under the new name.
   */
  function rename(
    from: string,
    to: string,
    idOf: (name: string) => string,
    edits: CircuitEdit[]
  ) {
    sweep.stop()
    bench.rename(idOf(from), idOf(to))
    plots.rename(from, to)
    const readers = plotters
      .map((plotter) => ({
        plotter,
        renamed: withInstrumentRenamed(plotter, from, to),
      }))
      .filter(
        ({ plotter, renamed }) =>
          renamed.x !== plotter.x ||
          renamed.y !== plotter.y ||
          renamed.series !== plotter.series
      )
    const others = supplies
      .filter(({ name }) => name !== from)
      .map((supply) => ({
        supply,
        formula: withInstrumentRenamedIn(supply.formula, from, to),
      }))
      .filter(({ supply, formula }) => formula !== supply.formula)
    const otherSweepers = sweepers
      .filter(({ name }) => name !== from)
      .map((sweeper) => ({
        sweeper,
        renamed: withFormulasRenamed(sweeper, from, to),
      }))
      .filter(
        ({ sweeper, renamed }) =>
          renamed.startFormula !== sweeper.startFormula ||
          renamed.endFormula !== sweeper.endFormula ||
          renamed.pointsFormula !== sweeper.pointsFormula
      )
    const environmentFormula =
      environment && withInstrumentRenamedIn(environment.formula, from, to)
    draft?.set(
      version!,
      ...edits,
      ...others.map(({ supply, formula }) => setSupply({ ...supply, formula })),
      ...(environment && environmentFormula !== environment.formula
        ? [setEnvironment(environment.celsius, environmentFormula!)]
        : []),
      ...otherSweepers.map(({ renamed }) => setSweeper(renamed)),
      ...readers.map(({ renamed }) => setPlotter(renamed))
    )
  }
  const whyNot = (instrument: Instrument) =>
    !draft
      ? "An older version cannot be changed."
      : terminals.length < 2
        ? "Put two terminals in the schematic first."
        : instrument === "Environment" && hasEnvironment
          ? "There is an environment already."
          : instrument === "Sweeper" && sweepers.length > 0
            ? "There is a sweeper already."
            : null
  /** Puts an instrument on the bench: at a cell when it was dropped there, else at the first free place. */
  function add(instrument: Instrument, at?: { x: number; y: number }) {
    if (whyNot(instrument)) return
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
    if (instrument === "Environment") {
      if (at) bench.put(environmentPanel, { ...at, ...environmentSize })
      draft?.set(version!, setEnvironment(roomTemperature))
    }
    if (instrument === "Sweeper") {
      const sweeper = newSweeper(taken)
      if (at) bench.put(sweeperPanelOf(sweeper.name), { ...at, ...sweeperSize })
      draft?.set(version!, setSweeper(sweeper))
    }
    if (meter) draft?.set(version!, setMeter(meter))
    if (supply) draft?.set(version!, setSupply(supply))
  }

  return (
    <div className="flex h-full flex-col">
      <HeaderAction>
        <RunControls
          isSweeping={sweep.running !== null}
          hasPoints={plotters.some(
            ({ name }) => plots.samplesOf(name).length > 0
          )}
          onRun={runBench}
          onStop={sweep.stop}
          onClear={plots.clearAll}
        />
      </HeaderAction>
      <div className="border-b bg-muted p-2">
        <InstrumentBar
          whyNot={whyNot}
          onAdd={(instrument) => add(instrument)}
        />
      </div>
      <div className="min-h-0 flex-1">
        <Board
          items={[
            schematic,
            ...sources,
            ...multimeters,
            ...plotterItems,
            ...sweeperItems,
            ...environmentItems,
          ]}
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
const SweeperIcon = iconOf.Sweeper
const EnvironmentIcon = iconOf["Environment"]

const isInstrument = (name: string): name is Instrument =>
  (instruments as readonly string[]).includes(name)

const panelOf = (supply: string) => `supply.${supply}`
const meterPanelOf = (meter: string) => `meter.${meter}`
const plotterPanelOf = (plotter: string) => `plotter.${plotter}`
/** What it was called when browsers began to remember its place. */
const environmentPanel = "chamber"
const sweeperPanelOf = (sweeper: string) => `sweeper.${sweeper}`
