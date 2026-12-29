import { useMemo } from "react"

import { Board, type BoardItem } from "@/bench/Board"
import {
  InstrumentBar,
  instrumentType,
} from "@/bench/instruments/InstrumentBar"
import {
  instrumentKinds,
  type BenchNow,
  type InstrumentKind,
} from "@/bench/instruments/kinds"
import type { Placement } from "@/bench/layout"
import { RunControls } from "@/bench/RunControls"
import { useBenchLayout } from "@/bench/useBenchLayout"
import { useBenchSetup } from "@/bench/useMeasurement"
import { useRun } from "@/bench/useRun"
import type { CircuitEdit } from "@/drafts/edits"
import { useStored } from "@/settings/useStored"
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
  const run = useRun(id, version, changes, setup, isOldSetup)
  const { sweep, plots, result } = run
  // Off at first: the wheel is for what is on the panels, such as the schematic.
  const [wheelZooms, setWheelZooms] = useStored("bench.wheelZooms", false)

  const instruments = useMemo(
    () =>
      setup
        ? instrumentKinds.flatMap((kind) =>
            kind.namesIn(setup).map((name) => ({
              kind,
              name,
              id: panelIdOf(kind, name),
              ...kind.size,
            }))
          )
        : [],
    [setup]
  )
  const layout = useBenchLayout(id, start, instruments)
  const taken = [
    ...instruments.map(({ name }) => name),
    ...(design?.parts.map(({ reference }) => reference) ?? []),
  ]
  const terminals = setup?.terminals ?? []

  const change =
    draft && ((...edits: CircuitEdit[]) => draft.set(version!, ...edits))
  const adjust =
    change &&
    ((edit: CircuitEdit) => {
      change(edit)
      run.startFirst()
    })

  const failure = error ?? setupError ?? run.failure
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
  const schematic: BoardItem = {
    placement: layout.layout[0],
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
        {run.problem && <ErrorBar message={run.problem} />}
      </DrawingArea>
    ),
  }

  const now: BenchNow | undefined = setup && {
    setup,
    settings: run.settings,
    evaluation: run.evaluation,
    measurement: result?.measurement,
    plotReadings: run.plotReadings,
    samplesOf: plots.samplesOf,
    progressOf: (sweeper) =>
      sweep.running?.sweeper === sweeper ? sweep.running.progress : null,
    failureOf: sweep.failureOf,
    isUnsaved: (edit) => draft?.pendingOf(edit) !== undefined,
    change,
    adjust,
  }
  const panels = instruments.map(({ kind, name, id }): BoardItem => {
    const Icon = kind.icon
    return {
      placement: layout.layout.find((placement) => placement.id === id)!,
      title: kind.hasOwnName ? `${name} · ${kind.name}` : kind.name,
      name: kind.hasOwnName
        ? {
            value: name,
            taken,
            onRename: change && ((to) => rename(kind, name, to)),
          }
        : undefined,
      icon: <Icon />,
      onRemove: change
        ? () => {
            if (sweep.running?.sweeper === name) sweep.stop()
            change(kind.remove(name))
          }
        : undefined,
      content: now && kind.panel(name, now),
    }
  })

  /**
   * Gives an instrument another name; its panel stays where it is, plotters go on reading it and formulas go on naming
   * it. A sweep that runs stops, as it knows the old name.
   */
  function rename(kind: InstrumentKind, from: string, to: string) {
    sweep.stop()
    layout.rename(panelIdOf(kind, from), panelIdOf(kind, to))
    plots.rename(from, to)
    change?.(
      ...instrumentKinds.flatMap((kind) => kind.rename(setup!, from, to))
    )
  }

  const whyNot = (kind: InstrumentKind) =>
    !draft
      ? "An older version cannot be changed."
      : terminals.length < 2
        ? "Put two terminals in the schematic first."
        : kind.onlyOne && instruments.some((other) => other.kind === kind)
          ? kind.onlyOne
          : null

  /** Puts an instrument on the bench: at a cell when it was dropped there, else at the first free place. */
  function add(kind: InstrumentKind, at?: { x: number; y: number }) {
    const added = whyNot(kind) === null && kind.create(taken, terminals)
    if (!added) return
    if (at) layout.put(panelIdOf(kind, added.name), { ...at, ...kind.size })
    // An earlier plotter with this name can have left its points.
    plots.clear(added.name)
    change?.(added.edit)
  }

  return (
    <div className="flex h-full flex-col">
      <HeaderAction>
        <RunControls
          isSweeping={sweep.running !== null}
          hasPoints={plots.hasPoints}
          onRun={run.start}
          onStop={sweep.stop}
          onClear={plots.clearAll}
        />
      </HeaderAction>
      <div className="border-b bg-muted p-2">
        <InstrumentBar whyNot={whyNot} onAdd={(kind) => add(kind)} />
      </div>
      <div className="min-h-0 flex-1">
        <Board
          items={[schematic, ...panels]}
          maximizedId={layout.maximizedId}
          onPlace={layout.move}
          onToggleMaximized={layout.toggleMaximized}
          view={layout.view}
          onView={layout.changeView}
          wheelZooms={wheelZooms}
          onToggleWheel={() => setWheelZooms((now) => !now)}
          onDrop={(data, at) => {
            const name = data.getData(instrumentType)
            const kind = instrumentKinds.find((kind) => kind.name === name)
            if (kind) add(kind, at)
          }}
        />
      </div>
    </div>
  )
}

const panelIdOf = (kind: InstrumentKind, name: string) => `${kind.id}.${name}`
