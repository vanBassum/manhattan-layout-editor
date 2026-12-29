import { vi } from "vitest"

import type { Schemas } from "@/api/client"
import { sampleOf } from "@/bench/instruments/plotters"
import { evaluate, problemText, settingsOf } from "@/bench/instruments/settings"
import { problemOf, valueNameOf, valuesOf } from "@/bench/instruments/sweepers"

type Values = Record<string, string>

/** The instruments beside the two resistors, by name. */
interface Bench {
  supplies: Record<string, Schemas["Supply"]>
  meters: Record<string, Schemas["Meter"]>
  plotters: Record<string, Schemas["Plotter"]>
  sweepers: Record<string, Schemas["Sweeper"]>
  environment: Schemas["BenchEnvironment"] | null
}

interface Project {
  id: string
  name: string
}

interface Version {
  number: number
  parent: number | null
  summary: string
  values: Values
  bench: Bench
}

/** IN – R1 – OUT – R2 – GND. Each part is 4 wide, from pin to pin. */
const parts = [
  { reference: "R1", x: 10, nets: ["IN", "OUT"] },
  { reference: "R2", x: 20, nets: ["OUT", "GND"] },
]

/**
 * Enough of the backend for a design with two resistors: versions, values, and the stream of changes. And for one
 * AI assistant. Its answers have the types of the real one.
 */
export class FakeBackend {
  /** Every change that was asked for: the last part of its address, and what was sent. */
  readonly changes: { path: string; body: unknown }[] = []
  /** Everything that was read, by its address. */
  readonly reads: string[] = []
  /** The message with which the next change is refused. */
  refusal: string | null = null
  isSignedIn = true
  /** The version and the unsaved changes of every measurement that was asked for. */
  readonly measurements: Schemas["DraftRequest"][] = []
  /** The parts whose footprint is still to be chosen. The others are a 1206. */
  partsWithoutFootprint: string[] = []
  /** How long after signing out the session is gone, in ms. With 0 that is before the answer. */
  signOutDelay = 0
  connections: Schemas["AiConnectionSummary"][] = []
  /** They all have the same design. */
  projects = [{ id: "p1", name: "Divider" }]

  private readonly versions: Version[] = [
    {
      number: 1,
      parent: null,
      summary: "Draw it",
      values: values("10k"),
      bench: {
        supplies: {},
        meters: {},
        plotters: {},
        sweepers: {},
        environment: null,
      },
    },
  ]
  private current = 1
  private readonly streams = new Set<FakeEventSource>()
  private held: (() => void)[] | null = null

  constructor() {
    const { streams } = this
    vi.stubGlobal("fetch", (request: Request) => this.answer(request))
    vi.stubGlobal(
      "EventSource",
      class extends FakeEventSource {
        constructor() {
          super()
          streams.add(this)
          queueMicrotask(() => this.send({ projectId: null }))
        }
      }
    )
  }

  /** Somebody else changes R1. */
  setR1(value: string) {
    const values = { ...this.design.values, R1: value }
    this.commit(`R1 is ${value}`, { ...this.design, values })
  }

  /** From now on measurements get no answer, until each is let go. */
  holdMeasurements() {
    this.held = []
  }

  /** Takes the oldest measurement that waits, to give it its answer later. */
  takeHeld() {
    return this.held!.shift()
  }

  /** The streams end, as when the backend starts again. */
  disconnect() {
    const open = [...this.streams]
    this.streams.clear()
    open.forEach((stream) => stream.fail())
  }

  /** Somebody signs out elsewhere, or the session ran out. */
  endSession() {
    this.isSignedIn = false
    this.disconnect()
  }

  private get design() {
    return this.versionOf(this.current)
  }

  private versionOf(number: number) {
    return this.versions.find((version) => version.number === number)!
  }

  private commit(summary: string, { values, bench }: Circuit) {
    const number = this.versions.length + 1
    this.versions.push({
      number,
      parent: this.current,
      summary,
      values,
      bench,
    })
    this.moveTo(number)
  }

  private moveTo(number: number) {
    this.current = number
    this.streams.forEach((stream) => stream.send({ projectId: "p1" }))
  }

  private async answer(request: Request): Promise<Response> {
    const url = new URL(request.url)
    if (request.method === "GET") this.reads.push(url.pathname)
    if (!this.isSignedIn) {
      return refuse(401, "Nobody is signed in.")
    }
    if (
      request.method !== "GET" &&
      request.headers.get("X-Manhattan-Csrf") !== "1"
    ) {
      return refuse(403, "This did not come from the viewer.")
    }
    const access = this.answerAccess(request.method, url.pathname)
    if (access) {
      return access
    }
    if (url.pathname === "/api/projects") {
      return Response.json(
        request.method === "POST"
          ? this.addProject(await request.json())
          : this.projects.map(summaryOf)
      )
    }
    const [id, ...rest] = url.pathname.replace("/api/projects/", "").split("/")
    const project = this.projects.find((p) => p.id === id)
    const path = rest.join("/")
    if (!project) {
      return refuse(404, `There is nothing at ${url.pathname}.`)
    }
    if (path === "duplicate") {
      return Response.json(this.addProject(await request.json()))
    }
    if (path === "measurements/operating-point") {
      return this.measure(await request.json())
    }
    if (path === "measurements/operating-point/sweep") {
      return this.sweep(await request.json())
    }
    if (path.startsWith("draft")) {
      return this.draft(path, await request.json())
    }
    return path === "versions"
      ? Response.json(this.history(project))
      : this.change(path, await request.json())
  }

  /** The steps of the sweeper in two halves. While measurements are held, the second waits. */
  private sweep(request: Schemas["DraftRequest"]): Response {
    this.measurements.push(request)
    const shown = this.withChanges(request)
    const [sweeper] = Object.values(shown.bench.sweepers)
    const problem = problemOf(sweeper)
    if (problem) return refuse(400, `${sweeper.name} cannot run. ${problem}`)

    const { values: numbers } = evaluate(settingsOf(setupOf(shown)))
    const points = valuesOf({
      ...sweeper,
      start: numbers[`${sweeper.name}.Start`],
      end: numbers[`${sweeper.name}.End`],
      points: numbers[`${sweeper.name}.Points`] ?? sweeper.points,
    }).map((value) => pointAt(shown, sweeper.name, value))
    const half = Math.ceil(points.length / 2)
    const event = (done: number, points: Schemas["RunPoint"][]) =>
      new TextEncoder().encode(
        `data: ${JSON.stringify({ done, total, points } satisfies Schemas["RunProgress"])}\n\n`
      )
    const total = points.length
    const { held } = this
    return new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(event(0, []))
          controller.enqueue(event(half, points.slice(0, half)))
          const finish = () => {
            // In two pieces, as a large event comes.
            const last = event(total, points.slice(half))
            controller.enqueue(last.slice(0, 40))
            controller.enqueue(last.slice(40))
            controller.close()
          }
          if (held) held.push(finish)
          else finish()
        },
      }),
      { headers: { "Content-Type": "text/event-stream" } }
    )
  }

  private draft(path: string, request: Schemas["DraftRequest"]): Response {
    const shown = this.withChanges(request)
    const drawing = drawingOf(shown)
    switch (path) {
      case "draft":
        return Response.json(this.review(request))
      case "draft/schematic":
        return Response.json({
          schematic: schematicOf(shown, this.partsWithoutFootprint),
          drawing,
        } satisfies Schemas["DrawnSchematic"])
      case "draft/board":
        return Response.json({
          board: boardOf(shown, this.partsWithoutFootprint),
          drawing,
        } satisfies Schemas["DrawnBoard"])
      case "draft/bench":
        return Response.json(setupOf(shown))
      default:
        return refuse(404, `There is nothing at ${path}.`)
    }
  }

  private review({
    version,
    changes,
  }: Schemas["DraftRequest"]): Schemas["ReviewedChange"][] {
    const shown = this.versionOf(Number(version))
    return changes.map(({ edit, madeOn }) => {
      const saved = settingOf(shown, edit)
      if (settingOf(edited(shown, edit), edit) === saved) {
        return { state: "same", saved: null, problem: null }
      }
      return settingOf(this.versionOf(madeOn), edit) === saved
        ? { state: "unsaved", saved: null, problem: null }
        : { state: "conflict", saved, problem: null }
    })
  }

  /** The version with the changes that can be saved. */
  private withChanges(request: Schemas["DraftRequest"]): Version {
    const shown = this.versionOf(Number(request.version))
    const reviewed = this.review(request)
    const edits = request.changes
      .filter((_, k) => reviewed[k].state === "unsaved")
      .map(({ edit }) => edit)
    return { ...shown, ...edits.reduce(edited, shown) }
  }

  private addProject({ name }: Schemas["ProjectNameRequest"]) {
    const project = { id: `p${this.projects.length + 1}`, name }
    this.projects.push(project)
    return summaryOf(project)
  }

  private answerAccess(method: string, path: string): Response | null {
    switch (`${method} ${path}`) {
      case "GET /api/auth/me":
        return Response.json({
          email: "owner@example.com",
          name: "The Owner",
        } satisfies Schemas["Me"])
      case "POST /api/auth/logout":
        // The stream breaks off when the browser leaves the page.
        if (this.signOutDelay > 0) {
          setTimeout(() => this.endSession(), this.signOutDelay)
        } else {
          this.endSession()
        }
        return Response.json({
          continueAt: "https://login.test/end-session",
        } satisfies Schemas["SignedOut"])
      case "GET /api/ai-clients/c1":
        return Response.json({
          name: "Claude",
          redirectUris: ["https://claude.test/callback"],
        } satisfies Schemas["AiClientSummary"])
      case "POST /api/ai-clients/c1/allow":
        return Response.json({
          continueAt: "https://claude.test/callback?code=1",
        } satisfies Schemas["AiClientAllowed"])
      case "GET /api/ai-connections":
        return Response.json(this.connections)
      case "DELETE /api/ai-connections/a1":
        this.connections = []
        return new Response(null, { status: 204 })
      default:
        return null
    }
  }

  private change(
    path: string,
    body: Schemas["EditRequest"] | Schemas["VersionRequest"]
  ): Response {
    this.changes.push({ path, body })
    if (this.refusal) {
      const message = this.refusal
      this.refusal = null
      return refuse(400, message)
    }
    if (body.version !== this.current) {
      return refuse(409, `It is at version ${this.current}.`)
    }
    if ("edits" in body) {
      const edits = body.edits as Schemas["CircuitEdit"][]
      this.commit(body.summary, edits.reduce(edited, this.design))
    } else if (path === "undo") {
      this.moveTo(this.design.parent!)
    } else if (path === "redo") {
      this.moveTo(this.redoTo!)
    } else {
      const number = Number(path.split("/")[1])
      this.commit(`Back to version ${number}`, this.versionOf(number))
    }
    return Response.json(statusOf(this.design))
  }

  private async measure(request: Schemas["DraftRequest"]): Promise<Response> {
    this.measurements.push(request)
    const answer = measured(this.withChanges(request))
    await new Promise<void>((resolve) =>
      this.held ? this.held.push(resolve) : resolve()
    )
    return Response.json(answer)
  }

  private get redoTo() {
    const made = this.versions.filter((v) => v.parent === this.current)
    return made.at(-1)?.number ?? null
  }

  private history(project: Project): Schemas["ProjectHistory"] {
    return {
      projectId: project.id,
      project: project.name,
      version: this.current,
      undoTo: this.design.parent,
      redoTo: this.redoTo,
      versions: this.versions
        .map(({ number, parent, summary }) => ({
          number,
          parent,
          summary,
          createdAt: "2026-12-16T12:00:00Z",
        }))
        .reverse(),
    }
  }
}

class FakeEventSource {
  static readonly CLOSED = 2
  readyState = 1
  onmessage: ((event: { data: string }) => void) | null = null
  onerror: (() => void) | null = null

  send(change: Schemas["ProjectChanged"]) {
    this.onmessage?.({ data: JSON.stringify(change) })
  }

  fail() {
    this.readyState = FakeEventSource.CLOSED
    this.onerror?.()
  }

  close() {
    this.onmessage = null
  }
}

type Circuit = Pick<Version, "values" | "bench">

function edited(circuit: Circuit, edit: Schemas["CircuitEdit"]): Circuit {
  const { values, bench } = circuit
  switch (edit.type) {
    case "set_value":
      return { values: { ...values, [edit.reference]: edit.value }, bench }
    case "set_environment": {
      const { celsius, formula = "" } = edit
      const environment = celsius === null ? null : { celsius, formula }
      return { values, bench: { ...bench, environment } }
    }
    case "set_supply": {
      const { name, kind, value, positive, negative, formula = "" } = edit
      const supply = { name, kind, value, positive, negative, formula }
      return {
        values,
        bench: { ...bench, supplies: { ...bench.supplies, [name]: supply } },
      }
    }
    case "remove_supply": {
      const supplies = { ...bench.supplies }
      delete supplies[edit.name]
      return { values, bench: { ...bench, supplies } }
    }
    case "set_meter": {
      const { name, positive, negative } = edit
      const meters = { ...bench.meters, [name]: { name, positive, negative } }
      return { values, bench: { ...bench, meters } }
    }
    case "remove_meter": {
      const meters = { ...bench.meters }
      delete meters[edit.name]
      return { values, bench: { ...bench, meters } }
    }
    case "set_plotter": {
      const { name, x = "", y = "", isLogX = false, isLogY = false } = edit
      const { series = "" } = edit
      const plotter = { name, x, y, isLogX, isLogY, series }
      const plotters = { ...bench.plotters, [name]: plotter }
      return { values, bench: { ...bench, plotters } }
    }
    case "remove_plotter": {
      const plotters = { ...bench.plotters }
      delete plotters[edit.name]
      return { values, bench: { ...bench, plotters } }
    }
    case "set_sweeper": {
      const { name, start, end, points, isLog = false } = edit
      const { series = null, quantity = "number" } = edit
      const { startFormula = "", endFormula = "", pointsFormula = "" } = edit
      const sweeper = {
        ...{ name, start, end, points, isLog, series, quantity },
        ...{ startFormula, endFormula, pointsFormula },
      }
      const sweepers = { ...bench.sweepers, [name]: sweeper }
      return { values, bench: { ...bench, sweepers } }
    }
    case "remove_sweeper": {
      const sweepers = { ...bench.sweepers }
      delete sweepers[edit.name]
      return { values, bench: { ...bench, sweepers } }
    }
    default:
      return circuit
  }
}

function settingOf(
  { values, bench }: Circuit,
  edit: Schemas["CircuitEdit"]
): string {
  switch (edit.type) {
    case "set_value":
      return values[edit.reference]
    case "set_environment":
      return JSON.stringify(bench.environment)
    case "set_supply":
    case "remove_supply":
      return JSON.stringify(bench.supplies[edit.name] ?? null)
    case "set_meter":
    case "remove_meter":
      return JSON.stringify(bench.meters[edit.name] ?? null)
    case "set_plotter":
    case "remove_plotter":
      return JSON.stringify(bench.plotters[edit.name] ?? null)
    case "set_sweeper":
    case "remove_sweeper":
      return JSON.stringify(bench.sweepers[edit.name] ?? null)
    default:
      return ""
  }
}

/** The bench of a version, as it is told. */
const setupOf = ({
  number: version,
  bench,
}: Pick<Version, "number" | "bench">): Schemas["BenchView"] => ({
  version,
  supplies: Object.values(bench.supplies),
  meters: Object.values(bench.meters),
  plotters: Object.values(bench.plotters),
  sweepers: Object.values(bench.sweepers),
  environment: bench.environment,
  // Here every net of the divider has a terminal.
  terminals: ["GND", "IN", "OUT"],
  trimmers: [],
  models: [],
  missing: [],
  problems: [],
  ac: null,
  acChannels: null,
  transient: null,
  transientChannels: null,
  spectrum: null,
})

/** What the bench reads with its sweeper at this value. */
function pointAt(
  version: Version,
  sweeper: string,
  value: number
): Schemas["RunPoint"] {
  const at = { ...version.bench.sweepers[sweeper], start: value }
  const bench = {
    ...version.bench,
    // Its value is its start while it does not run.
    sweepers: { [sweeper]: { ...at, startFormula: "" } },
  }
  const { measurement } = measured({ ...version, bench })
  const { readings, temperature } = measurement
  return {
    readings:
      readings &&
      sampleOf(readings, temperature, { [valueNameOf(sweeper)]: value }),
    problem: readings ? null : measurement.missing[0].message,
  }
}

/** The divider has 11 V on IN by itself. Every supply is as if it drives the divider alone. */
function measured({
  number: version,
  values,
  bench,
}: Version): Schemas["DrawnOperatingPoint"] {
  const setup = setupOf({ number: version, bench })
  const { values: numbers, problems } = evaluate(settingsOf(setup))
  const missing: Schemas["CircuitGap"][] =
    Object.keys(problems).length > 0
      ? [{ kind: "bench", subject: null, message: problemText(problems) }]
      : []
  const isValid = missing.length === 0
  const ohms = (reference: string) => 1000 * parseFloat(values[reference])
  const load = ohms("R1") + ohms("R2")
  const volts: Record<string, number> = {
    GND: 0,
    IN: 11,
    OUT: (11 * ohms("R2")) / load,
  }
  const supplyReading = ({ name, kind }: Schemas["Supply"]) => {
    const [volts, amps] =
      kind === "voltage"
        ? [numbers[`${name}.Voltage`], numbers[`${name}.Voltage`] / load]
        : [numbers[`${name}.Current`] * load, numbers[`${name}.Current`]]
    return { name, kind, volts, amps, watts: volts * amps }
  }
  return {
    checks: [],
    measurement: {
      limits: null,
      status: isValid ? "valid" : "notMeasured",
      version,
      temporary: [],
      missing,
      problem: null,
      temperature: numbers["Environment.Temperature"] ?? 25,
      trimmers: [],
      readings: isValid
        ? {
            nets: ["IN", "OUT"].map((net) => ({ net, volts: volts[net] })),
            transistors: [],
            diodes: [],
            resistors: [],
            capacitors: [],
            inductors: [],
            currentSources: [],
            supplies: setup.supplies.map(supplyReading),
            meters: setup.meters.map(({ name, positive, negative }) => ({
              name,
              volts: volts[positive] - volts[negative],
            })),
          }
        : null,
      method: null,
    },
    bench: setup,
    things: [],
    stretches: [],
    drawing: drawingOf({ number: version, values }),
  }
}

function values(r1: string): Values {
  return { R1: r1, R2: "1k" }
}

const refuse = (status: number, detail: string) =>
  Response.json({ status, detail }, { status })

const summaryOf = ({ id, name }: Project): Schemas["ProjectSummary"] => ({
  id,
  name,
  createdAt: "2026-12-16T12:00:00Z",
  version: 1,
})

const statusOf = (version: Version): Schemas["DesignStatus"] => ({
  projectId: "p1",
  project: "Divider",
  version: version.number,
  summary: version.summary,
  schematicProblems: [],
  boardProblems: ["R2.2 does not reach the copper of GND."],
  pinsToUpdate: [],
})

const schematicOf = (
  version: Version,
  partsWithoutFootprint: string[]
): Schemas["SchematicView"] => ({
  status: statusOf(version),
  parts: parts.map(({ reference, x, nets }) => ({
    reference,
    component: "resistor",
    value: version.values[reference],
    x,
    y: 5,
    rotation: 0,
    mirrored: false,
    area: [x - 2, 4, 4, 2],
    footprint: partsWithoutFootprint.includes(reference) ? null : "1206",
    needsFootprint: partsWithoutFootprint.includes(reference),
    pins: nets.map((net, k) => ({
      number: `${k + 1}`,
      name: null,
      x: x - 2 + 4 * k,
      y: 5,
      net,
      noConnect: null,
    })),
  })),
  wires: [],
  labels: [],
})

const boardOf = (
  version: Version,
  partsWithoutFootprint: string[]
): Schemas["BoardView"] => ({
  status: statusOf(version),
  isolation: 0.5,
  parts: parts.map(({ reference, x, nets }) => ({
    reference,
    component: "resistor",
    value: version.values[reference],
    footprint: "1206",
    x,
    y: 5,
    rotation: 0,
    body: [],
    maxLeadLength: 5,
    leads: nets.map((net, k) => ({
      pin: `${k + 1}`,
      name: null,
      net,
      from: [x - 1 + 2 * k, 5],
      to: [x - 2 + 4 * k, 5],
      status: "connected" as const,
    })),
  })),
  islands: [
    { net: "IN", rects: [[0, 0, 8, 10]], plane: false, pins: [] },
    { net: "OUT", rects: [[8, 0, 12.5, 10]], plane: false, pins: [] },
  ],
  partsWithoutFootprint,
  partsNotOnBoard: [],
})

const drawingOf = (
  version: Pick<Version, "number" | "values">
): Schemas["DrawingView"] => ({
  // Every version is a bit larger than the one before.
  bounds: [6, 2, 18 + version.number, 6],
  items: [
    {
      type: "path",
      part: null,
      net: "OUT",
      stretch: null,
      layer: null,
      lines: [
        [
          [12, 5],
          [18, 5],
        ],
      ],
      closed: false,
      fill: null,
      stroke: "wire",
      strokeWidth: 0.1,
    },
    {
      type: "text",
      part: null,
      net: "OUT",
      stretch: null,
      layer: "netNames",
      position: [15, 4.5],
      text: "OUT",
      size: 0.6,
      fitsUpTo: null,
      ink: "netName",
      anchor: "middle",
    },
    ...parts.map(({ reference, x }) => ({
      type: "circle" as const,
      part: reference,
      net: null,
      stretch: null,
      layer: "components" as const,
      center: [x, 5],
      radius: 1,
      fill: null,
      stroke: "symbol" as const,
      strokeWidth: 0.1,
    })),
    ...parts.map(({ reference, x }) => ({
      type: "text" as const,
      part: reference,
      net: null,
      stretch: null,
      layer: "references" as const,
      position: [x, 4],
      text: `${reference} ${version.values[reference]}`,
      size: 0.6,
      fitsUpTo: null,
      ink: "text" as const,
      anchor: "start" as const,
    })),
  ],
})
