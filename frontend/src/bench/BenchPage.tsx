import { BatteryMedium, Gauge } from "lucide-react"
import { useMemo, useState } from "react"

import { Board, type BoardItem } from "@/bench/Board"
import { AddInstrument } from "@/bench/instruments/AddInstrument"
import {
  newSupply,
  removeSupply,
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
const instrumentSize = { w: 5, h: 3 }
const meterSize = { w: 4, h: 2 }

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
    icon: <BatteryMedium />,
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
    icon: <Gauge />,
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

  return (
    <div className="h-full">
      <HeaderAction>
        <RunButton
          isRunning={isRunning}
          onToggle={() => setIsRunning((now) => !now)}
        />
      </HeaderAction>
      <Board
        items={[schematic, ...sources, ...multimeters]}
        maximizedId={bench.maximizedId}
        onPlace={bench.move}
        onToggleMaximized={bench.toggleMaximized}
        view={bench.view}
        onView={bench.changeView}
        corner={
          <AddInstrument
            why={
              !draft
                ? "An older version cannot be changed."
                : terminals.length < 2
                  ? "Put two terminals in the schematic first."
                  : null
            }
            onAdd={(instrument) => {
              const meter =
                instrument === "Multimeter" ? newMeter(taken, terminals) : null
              const supply =
                instrument === "DC Source" ? newSupply(taken, terminals) : null
              if (meter) draft?.set(version!, setMeter(meter))
              if (supply) draft?.set(version!, setSupply(supply))
            }}
          />
        }
      />
    </div>
  )
}

const panelOf = (supply: string) => `supply.${supply}`
const meterPanelOf = (meter: string) => `meter.${meter}`
