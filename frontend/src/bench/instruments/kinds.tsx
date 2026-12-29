import {
  BatteryMedium,
  ChartScatter,
  Gauge,
  type LucideIcon,
  Thermometer,
  TrendingUp,
} from "lucide-react"
import type { ReactNode } from "react"

import {
  environmentTemperature,
  roomTemperature,
  setEnvironment,
} from "@/bench/instruments/environment"
import { EnvironmentPanel } from "@/bench/instruments/EnvironmentPanel"
import {
  withInstrumentRenamedIn,
  type Sample,
} from "@/bench/instruments/formula"
import { renameEdits } from "@/bench/instruments/instruments"
import { MeterPanel } from "@/bench/instruments/MeterPanel"
import { newMeter, removeMeter, setMeter } from "@/bench/instruments/meters"
import { PlotterPanel } from "@/bench/instruments/PlotterPanel"
import {
  newPlotter,
  removePlotter,
  setPlotter,
  withInstrumentRenamed,
  type PlotReading,
} from "@/bench/instruments/plotters"
import {
  formulasFor,
  formulasForSweeper,
  isUsed,
  settingOfSupply,
  sweeperNow,
  type Evaluation,
  type Setting,
} from "@/bench/instruments/settings"
import {
  newSupply,
  removeSupply,
  setSupply,
} from "@/bench/instruments/supplies"
import { SupplyPanel } from "@/bench/instruments/SupplyPanel"
import {
  newSweeper,
  removeSweeper,
  setSweeper,
  valueNameOf,
  withFormulasRenamed,
  type SweepProgress,
} from "@/bench/instruments/sweepers"
import { SweeperPanel } from "@/bench/instruments/SweeperPanel"
import type { BenchSetup, Measurement } from "@/bench/useMeasurement"
import type { CircuitEdit } from "@/drafts/edits"

/** The bench as it is now, for what is on the panels. */
export interface BenchNow {
  setup: BenchSetup
  settings: Setting[]
  evaluation: Evaluation
  /** Undefined while nothing is measured. */
  measurement: Measurement | undefined
  plotReadings: PlotReading[]
  samplesOf: (plotter: string) => Sample[]
  /** Null when it does not run. */
  progressOf: (sweeper: string) => SweepProgress | null
  /** Why the last sweep went wrong. */
  failureOf: (sweeper: string) => string | null
  isUnsaved: (edit: CircuitEdit) => boolean
  /** Null when nothing can be changed, such as on an older version. */
  change: ((edit: CircuitEdit) => void) | null
  /** The same for what drives the circuit: that is measured at once. */
  adjust: ((edit: CircuitEdit) => void) | null
}

/** A kind of instrument: everything that the bench has to know of it. */
export interface InstrumentKind {
  /** What it is called in the bar, and after its own name on its panels. */
  name: string
  /** What the browser remembers the places of its panels by. */
  id: string
  icon: LucideIcon
  /** How large it is when it comes on the bench, in cells. */
  size: { w: number; h: number }
  /** The name of every one that is on the bench. */
  namesIn: (setup: BenchSetup) => string[]
  /** For an instrument of which there is one at most: what is said when it is there. */
  onlyOne?: string
  /** Whether each has a name to choose. */
  hasOwnName: boolean
  /** Null when there is nothing to connect it to. */
  create: (
    taken: string[],
    terminals: string[]
  ) => { name: string; edit: CircuitEdit } | null
  remove: (name: string) => CircuitEdit
  /** The edits to all of this kind when an instrument, of whatever kind, is called otherwise. */
  rename: (setup: BenchSetup, from: string, to: string) => CircuitEdit[]
  /** What is on the panel of one of them. */
  panel: (name: string, bench: BenchNow) => ReactNode
}

const dcSource: InstrumentKind = {
  name: "DC Source",
  id: "supply",
  icon: BatteryMedium,
  size: { w: 5, h: 4 },
  hasOwnName: true,
  namesIn: ({ supplies }) => supplies.map(({ name }) => name),
  create(taken, terminals) {
    const supply = newSupply(taken, terminals)
    return supply && { name: supply.name, edit: setSupply(supply) }
  },
  remove: removeSupply,
  rename: ({ supplies }, from, to) =>
    renameEdits(supplies, from, to, {
      renamedIn: (supply) => ({
        ...supply,
        formula: withInstrumentRenamedIn(supply.formula, from, to),
      }),
      set: setSupply,
      remove: removeSupply,
    }),
  panel(name, { setup, settings, measurement, isUnsaved, adjust }) {
    const supply = named(setup.supplies, name)
    return (
      <SupplyPanel
        supply={supply}
        terminals={setup.terminals}
        reading={
          measurement?.readings?.supplies.find((s) => s.name === name) ?? null
        }
        isUnsaved={isUnsaved(setSupply(supply))}
        formulas={formulasFor(settings, settingOfSupply(supply))}
        onChange={adjust && ((next) => adjust(setSupply(next)))}
      />
    )
  },
}

const multimeter: InstrumentKind = {
  name: "Multimeter",
  id: "meter",
  icon: Gauge,
  size: { w: 4, h: 3 },
  hasOwnName: true,
  namesIn: ({ meters }) => meters.map(({ name }) => name),
  create(taken, terminals) {
    const meter = newMeter(taken, terminals)
    return meter && { name: meter.name, edit: setMeter(meter) }
  },
  remove: removeMeter,
  rename: ({ meters }, from, to) =>
    renameEdits(meters, from, to, {
      renamedIn: (meter) => meter,
      set: setMeter,
      remove: removeMeter,
    }),
  panel: (name, { setup, measurement, change }) => (
    <MeterPanel
      meter={named(setup.meters, name)}
      terminals={setup.terminals}
      reading={
        measurement?.readings?.meters.find((m) => m.name === name) ?? null
      }
      onChange={change && ((next) => change(setMeter(next)))}
    />
  ),
}

const plotter: InstrumentKind = {
  name: "Plotter",
  id: "plotter",
  icon: ChartScatter,
  size: { w: 8, h: 7 },
  hasOwnName: true,
  namesIn: ({ plotters }) => plotters.map(({ name }) => name),
  create(taken) {
    const plotter = newPlotter(taken)
    return { name: plotter.name, edit: setPlotter(plotter) }
  },
  remove: removePlotter,
  rename: ({ plotters }, from, to) =>
    renameEdits(plotters, from, to, {
      renamedIn: (plotter) => withInstrumentRenamed(plotter, from, to),
      set: setPlotter,
      remove: removePlotter,
    }),
  panel: (name, { setup, plotReadings, samplesOf, change }) => (
    <PlotterPanel
      plotter={named(setup.plotters, name)}
      readings={plotReadings}
      samples={samplesOf(name)}
      onChange={change && ((next) => change(setPlotter(next)))}
    />
  ),
}

const sweeper: InstrumentKind = {
  name: "Sweeper",
  id: "sweeper",
  icon: TrendingUp,
  size: { w: 5, h: 5 },
  onlyOne: "There is a sweeper already.",
  hasOwnName: true,
  namesIn: ({ sweepers }) => sweepers.map(({ name }) => name),
  create(taken) {
    const sweeper = newSweeper(taken)
    return { name: sweeper.name, edit: setSweeper(sweeper) }
  },
  remove: removeSweeper,
  rename: ({ sweepers }, from, to) =>
    renameEdits(sweepers, from, to, {
      renamedIn: (sweeper) => withFormulasRenamed(sweeper, from, to),
      set: setSweeper,
      remove: removeSweeper,
    }),
  panel(name, bench) {
    const { setup, settings, evaluation, change } = bench
    const sweeper = named(setup.sweepers, name)
    return (
      <SweeperPanel
        sweeper={sweeper}
        now={sweeperNow(sweeper, evaluation)}
        formulas={formulasForSweeper(settings, name)}
        isUsed={isUsed(evaluation, valueNameOf(name))}
        progress={bench.progressOf(name)}
        failure={bench.failureOf(name)}
        onChange={change && ((next) => change(setSweeper(next)))}
      />
    )
  },
}

const environment: InstrumentKind = {
  name: "Environment",
  id: "environment",
  icon: Thermometer,
  size: { w: 5, h: 3 },
  onlyOne: "There is an environment already.",
  hasOwnName: false,
  namesIn: ({ environment }) => (environment ? ["Environment"] : []),
  create: () => ({
    name: "Environment",
    edit: setEnvironment({ celsius: roomTemperature, formula: "" }),
  }),
  remove: () => setEnvironment(null),
  rename({ environment }, from, to) {
    if (!environment) return []
    const formula = withInstrumentRenamedIn(environment.formula, from, to)
    return formula === environment.formula
      ? []
      : [setEnvironment({ ...environment, formula })]
  },
  panel: (_, { setup, settings, measurement, isUnsaved, adjust }) => (
    <EnvironmentPanel
      environment={setup.environment!}
      formulas={formulasFor(settings, environmentTemperature.name)}
      reading={measurement?.readings ? measurement.temperature : null}
      isUnsaved={isUnsaved(setEnvironment(null))}
      onChange={adjust && ((next) => adjust(setEnvironment(next)))}
    />
  ),
}

/** Every instrument that can be put on the bench, in the order of the bar. */
export const instrumentKinds = [
  dcSource,
  multimeter,
  plotter,
  sweeper,
  environment,
]

const named = <T extends { name: string }>(instruments: T[], name: string) =>
  instruments.find((instrument) => instrument.name === name)!
