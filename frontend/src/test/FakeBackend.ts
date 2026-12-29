import { vi } from "vitest"

import type { Schemas } from "@/api/client"

type Values = Record<string, string>

/** What the two resistors are measured with. There is a trimmer too, that does nothing. */
interface Bench {
  sources: Record<string, number>
  /** By name. */
  supplies: Record<string, Schemas["Supply"]>
  /** By name. */
  meters: Record<string, Schemas["Meter"]>
  /** By name. */
  plotters: Record<string, Schemas["Plotter"]>
  /** By name. */
  sweepers: Record<string, Schemas["Sweeper"]>
  percent: number | null
  /** How warm the environment is; null without one. */
  environment: number | null
  environmentFormula: string
  sweep: Schemas["SweepData"] | null
  channels: Schemas["ChannelData"][] | null
  x: Schemas["ChannelData"] | null
  ac: Schemas["AcData"] | null
  acChannels: Schemas["AcChannelData"][] | null
  transient: Schemas["TransientData"] | null
  transientChannels: Schemas["ChannelData"][] | null
  spectrum: Schemas["SpectrumData"] | null
  limitSets: Record<string, Schemas["LimitSetData"]>
  /** By part. */
  chosenLimits: Record<string, string | null>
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
  /** The message with which the next change is refused. */
  refusal: string | null = null
  isSignedIn = true
  /** The version and the unsaved changes of every measurement that was asked for. */
  readonly measurements: Schemas["OperatingPointRequest"][] = []
  /** Every point of a frequency response that was asked for. */
  readonly acPoints: Schemas["AcPoint"][] = []
  /** Every moment of a measurement over the time that was asked for. */
  readonly moments: Schemas["TransientPoint"][] = []
  /** The points of a sweep that have no answer. */
  failedPoints: number[] = []
  /** The parts whose footprint is still to be chosen. The others are a 1206. */
  partsWithoutFootprint: string[] = []
  /** The traces of a frequency response, or over the time, that have no answer. */
  failedTraces: number[] = []
  /** Whether the distortion of a spectrum stays what it is. */
  isSettled = true
  /** How the parts stand over all of a measurement over the time. */
  transientLimits: Schemas["TransientLimits"] = {
    exceeded: [],
    unknown: [],
    within: [],
    coverage: { partsWithLimits: 0, parts: 0, warnings: [] },
  }
  /** Why the simulator has no answer. */
  simulatorProblem: string | null = null
  /** Why a frequency response, or a measurement over the time, is refused. */
  analysisProblem: string | null = null
  /** Why nothing is told about the sweep. */
  setupProblem: string | null = null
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
        sources: { IN: 11 },
        supplies: {},
        meters: {},
        plotters: {},
        sweepers: {},
        percent: 80,
        environment: null,
        environmentFormula: "",
        sweep: null,
        channels: null,
        x: null,
        ac: null,
        acChannels: null,
        transient: null,
        transientChannels: null,
        spectrum: null,
        limitSets: {},
        chosenLimits: {},
      },
    },
  ]
  private current = 1
  private readonly streams = new Set<FakeEventSource>()
  private held: (() => void)[] | null = null
  private setupHeld: Promise<void> | null = null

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

  /** From now on nothing is told about the sweep, until this is called. */
  holdSetup() {
    let letGo = () => {}
    this.setupHeld = new Promise((resolve) => (letGo = resolve))
    return letGo
  }

  /** Takes the oldest measurement that waits, to give it its answer later. */
  takeHeld() {
    return this.held!.shift()!
  }

  /** Gives the oldest measurement that waits its answer. */
  letGo() {
    this.takeHeld()()
  }

  /** Nothing is on IN from now on. */
  removeSource() {
    const bench = { ...this.design.bench, sources: {} }
    this.commit("No source", { ...this.design, bench })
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
    if (path === "measurements/operating-point/sweep/setup") {
      await this.setupHeld
      if (this.setupProblem) {
        return refuse(400, this.setupProblem)
      }
      return Response.json(sweepSetup(this.withChanges(await request.json())))
    }
    if (path === "measurements/operating-point/sweep") {
      return this.sweep(await request.json())
    }
    if (path === "measurements/ac/setup") {
      return Response.json(acSetup(this.withChanges(await request.json())))
    }
    if (path === "measurements/ac/point") {
      return this.acPoint(await request.json())
    }
    if (path === "measurements/transient/setup") {
      return Response.json(
        transientSetup(this.withChanges(await request.json()))
      )
    }
    if (path === "measurements/transient/point") {
      return this.film(await request.json())
    }
    if (path === "measurements/transient") {
      return this.transient(await request.json())
    }
    if (path === "measurements/ac") {
      return this.ac(await request.json())
    }
    if (path.startsWith("draft")) {
      return this.draft(path, await request.json())
    }
    return path === "versions"
      ? Response.json(this.history(project))
      : this.change(path, await request.json())
  }

  private sweep(request: Schemas["DraftRequest"]): Response {
    this.measurements.push(request)
    const result = sweepResult(this.withChanges(request), this.failedPoints)
    return this.stream(result.columns[0].values.length, result)
  }

  private ac(request: Schemas["AcRequest"]): Response {
    this.measurements.push(request)
    const shown = this.withChanges(request)
    const problem = this.analysisProblem ?? acSetup(shown).problem
    if (problem) {
      return refuse(400, problem)
    }
    const result = acResult(shown, this.failedTraces, request.cutoff ?? null)
    const traces = result.traces?.values.length ?? 1
    return this.stream(result.frequencies.length * traces, result)
  }

  private acPoint(request: Schemas["AcPointRequest"]): Response {
    this.acPoints.push(request.at)
    const shown = this.withChanges(request)
    return request.at.inputs === acSetup(shown).inputs
      ? Response.json(acPoint(shown, request.at))
      : refuse(400, "The circuit changed after this was measured.")
  }

  private transient(request: Schemas["TransientRunRequest"]): Response {
    this.measurements.push(request)
    const shown = this.withChanges(request)
    const problem = this.analysisProblem ?? transientSetup(shown).problem
    if (problem) {
      return refuse(400, problem)
    }
    const result = transientResult(
      shown,
      this.failedTraces,
      request.window ?? null,
      this.transientLimits,
      this.isSettled
    )
    return this.stream(result.curves.length * 100, result)
  }

  private film(request: Schemas["TransientPointRequest"]): Response {
    this.moments.push(request.at)
    const shown = this.withChanges(request)
    return request.at.inputs === transientSetup(shown).inputs
      ? Response.json(filmOf(shown, request.at))
      : refuse(400, "The circuit changed after this was measured.")
  }

  /** The events of an analysis. While measurements are held, the result waits. */
  private stream(total: number, result: object): Response {
    const event = (progress: {
      done: number
      total: number
      result: object | null
    }) => new TextEncoder().encode(`data: ${JSON.stringify(progress)}\n\n`)
    const { held } = this
    return new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(event({ done: 0, total, result: null }))
          const finish = () => {
            // In two pieces, as a large event comes.
            const last = event({ done: total, total, result })
            controller.enqueue(last.slice(0, 40))
            controller.enqueue(last.slice(40))
            controller.close()
          }
          if (held) {
            held.push(finish)
          } else {
            finish()
          }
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
        return Response.json(measured(shown, null).bench)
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
      if (edit.type === "set_limits" && edit.set?.source === "") {
        return { state: "impossible", saved: null, problem: "Say where from." }
      }
      if (edit.type === "set_temperature" && (edit.celsius ?? 0) > 200) {
        return { state: "impossible", saved: null, problem: "That is too hot." }
      }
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

  private async measure(
    request: Schemas["OperatingPointRequest"]
  ): Promise<Response> {
    this.measurements.push(request)
    const shown = this.withChanges(request)
    // A point of a sweep is measured with another voltage on IN.
    const bench = request.at
      ? { ...shown.bench, sources: { IN: request.at.x } }
      : shown.bench
    const answer = measured({ ...shown, bench }, this.simulatorProblem)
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
    case "set_trimmer":
      return { values, bench: { ...bench, percent: edit.percent } }
    case "set_temperature":
      return {
        values,
        bench: {
          ...bench,
          environment: edit.celsius,
          environmentFormula: edit.formula ?? "",
        },
      }
    case "set_source": {
      const sources = { ...bench.sources }
      delete sources[edit.net]
      if (edit.volts !== null) {
        sources[edit.net] = edit.volts
      }
      return { values, bench: { ...bench, sources } }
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
    case "rename_instrument": {
      const { name, newName } = edit
      const supplies = { ...bench.supplies }
      const meters = { ...bench.meters }
      if (supplies[name])
        supplies[newName] = { ...supplies[name], name: newName }
      if (meters[name]) meters[newName] = { ...meters[name], name: newName }
      delete supplies[name]
      delete meters[name]
      return { values, bench: { ...bench, supplies, meters } }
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
    case "set_sweep":
      return { values, bench: { ...bench, sweep: edit.sweep } }
    case "set_channels":
      return { values, bench: { ...bench, channels: edit.channels } }
    case "set_x_axis":
      return { values, bench: { ...bench, x: edit.x } }
    case "set_ac":
      return { values, bench: { ...bench, ac: edit.ac } }
    case "set_ac_channels":
      return { values, bench: { ...bench, acChannels: edit.channels } }
    case "set_transient":
      return { values, bench: { ...bench, transient: edit.transient } }
    case "set_transient_channels":
      return { values, bench: { ...bench, transientChannels: edit.channels } }
    case "set_spectrum":
      return { values, bench: { ...bench, spectrum: edit.spectrum } }
    case "set_limits": {
      const limitSets = { ...bench.limitSets }
      delete limitSets[edit.name]
      if (edit.set) {
        limitSets[edit.name] = edit.set
      }
      return { values, bench: { ...bench, limitSets } }
    }
    case "use_limits": {
      const chosenLimits = { ...bench.chosenLimits }
      for (const reference of edit.references) {
        chosenLimits[reference] = edit.limits
      }
      return { values, bench: { ...bench, chosenLimits } }
    }
    case "set_model":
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
    case "set_trimmer":
      return bench.percent === null ? "not set" : `${bench.percent} %`
    case "set_temperature":
      return `${bench.environment} °C ${bench.environmentFormula}`
    case "set_source":
      return edit.net in bench.sources
        ? `${bench.sources[edit.net]} V`
        : "no source"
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
    case "rename_instrument":
      return edit.name in bench.supplies || edit.name in bench.meters
        ? `called ${edit.name}`
        : "not on the bench"
    case "set_sweep":
      return JSON.stringify(bench.sweep)
    case "set_channels":
      return JSON.stringify(bench.channels)
    case "set_x_axis":
      return JSON.stringify(bench.x)
    case "set_ac":
      return JSON.stringify(bench.ac)
    case "set_ac_channels":
      return JSON.stringify(bench.acChannels)
    case "set_transient":
      return JSON.stringify(bench.transient)
    case "set_transient_channels":
      return JSON.stringify(bench.transientChannels)
    case "set_spectrum":
      return JSON.stringify(bench.spectrum)
    case "set_limits":
      return JSON.stringify(bench.limitSets[edit.name] ?? null)
    case "use_limits":
      return edit.references
        .map((reference) => bench.chosenLimits[reference] ?? "by its value")
        .join()
    case "set_model":
      return ""
  }
}

/** The voltage on OUT, and no numbers without a source on IN. */
function measured(
  { number: version, values, bench }: Version,
  problem: string | null
): Schemas["DrawnOperatingPoint"] {
  const missing: Schemas["CircuitGap"][] =
    "IN" in bench.sources
      ? []
      : [{ kind: "source", subject: "IN", message: "IN needs a source." }]
  // As the real one: only the bench works formulas out.
  for (const { name, formula } of Object.values(bench.supplies)) {
    if (formula === "") continue
    const message = `${name} is set to a formula.`
    missing.push({ kind: "value", subject: name, message })
  }
  const isValid = missing.length === 0 && problem === null
  const ohms = (reference: string) => 1000 * parseFloat(values[reference])
  const amps = bench.sources.IN / (ohms("R1") + ohms("R2"))
  const out = amps * ohms("R2")
  const drawing = drawingOf({ number: version, values })
  const checks = isValid
    ? ["R1", "R2"].flatMap((name) =>
        checksOf(bench, name, amps * amps * ohms(name))
      )
    : []
  return {
    checks,
    measurement: {
      limits: isValid
        ? {
            exceeded: checks.filter(({ outcome }) => outcome === "exceeded"),
            unknown: checks.filter(({ outcome }) => outcome === "unknown"),
            coverage: coverageOf(bench),
          }
        : null,
      status: isValid ? "valid" : problem ? "invalid" : "notMeasured",
      version,
      temporary: [],
      missing,
      problem,
      temperature: bench.environment ?? 25,
      trimmers: [],
      readings: isValid
        ? {
            nets: [
              { net: "IN", volts: bench.sources.IN },
              { net: "OUT", volts: out },
            ],
            sources: [
              {
                net: "IN",
                volts: bench.sources.IN,
                amps,
                watts: amps * bench.sources.IN,
              },
            ],
            transistors: [],
            diodes: [],
            resistors: [],
            capacitors: [],
            inductors: [],
            currentSources: [],
            // As if each drove the divider alone.
            supplies: Object.values(bench.supplies).map((supply) => {
              const load = ohms("R1") + ohms("R2")
              const [volts, current] =
                supply.kind === "voltage"
                  ? [supply.value, supply.value / load]
                  : [supply.value * load, supply.value]
              return {
                name: supply.name,
                kind: supply.kind,
                volts,
                amps: current,
                watts: volts * current,
              }
            }),
            // Between the nets of the divider, measured from ground.
            meters: Object.values(bench.meters).map((meter) => {
              const on: Record<string, number> = {
                GND: 0,
                IN: bench.sources.IN,
                OUT: out,
              }
              return {
                name: meter.name,
                volts: on[meter.positive] - on[meter.negative],
              }
            }),
          }
        : null,
      method: isValid
        ? {
            simulator: "fake-1",
            tolerances: { relative: 1e-6, volts: 1e-9, amps: 1e-12 },
            balance: { net: "OUT", rest: 0, allowed: 1e-9 },
          }
        : null,
    },
    bench: {
      version,
      sources: Object.entries(bench.sources).map(([net, volts]) => ({
        net,
        volts,
      })),
      supplies: Object.values(bench.supplies),
      meters: Object.values(bench.meters),
      plotters: Object.values(bench.plotters),
      sweepers: Object.values(bench.sweepers),
      // Here every net of the divider has a terminal.
      terminals: ["GND", "IN", "OUT"],
      trimmers: [{ reference: "RV1", value: "10k", percent: bench.percent }],
      temperature: bench.environment ?? 25,
      hasEnvironment: bench.environment !== null,
      environmentFormula: bench.environmentFormula,
      models: [],
      missing,
      freeNets: ["IN", "OUT"].filter((net) => !(net in bench.sources)),
      sweep: bench.sweep,
      channels: bench.channels,
      x: bench.x,
      ac: bench.ac,
      acChannels: bench.acChannels,
      transient: bench.transient,
      transientChannels: bench.transientChannels,
      spectrum: bench.spectrum,
    },
    things: isValid
      ? [
          thingOf("sources", "IN", [
            ["I(IN)", "Current", amps, "A"],
            ["P(IN)", "Power", amps * bench.sources.IN, "W"],
          ]),
          thingOf("nets", "IN", [["IN", "Voltage", bench.sources.IN, "V"]]),
          thingOf("nets", "OUT", [["OUT", "Voltage", out, "V"]]),
          ...["R1", "R2"].map((name) =>
            thingOf("resistors", name, [
              [`I(${name})`, "Current", amps, "A"],
              [`P(${name})`, "Power", amps * amps * ohms(name), "W"],
            ])
          ),
        ]
      : [],
    stretches: isValid
      ? [
          {
            net: "OUT",
            parts: ["R1", "R2"],
            volts: out,
            amps,
            currentReading: "I(R1)",
          },
        ]
      : [],
    drawing: isValid
      ? {
          ...drawing,
          items: [
            ...drawing.items.map((item) =>
              item.type === "path" ? { ...item, stretch: 0 } : item
            ),
            reading("currents", [13, 5.6], "fits closer", 0.2),
            reading("voltages", [15, 5.6], `${out} V`, 0.6),
          ],
        }
      : drawing,
  }
}

const reading = (
  layer: "voltages" | "currents",
  position: number[],
  text: string,
  fitsUpTo: number
): Schemas["DrawingView"]["items"][number] => ({
  type: "text",
  part: null,
  net: "OUT",
  stretch: 0,
  layer,
  position,
  text,
  size: 0.6,
  fitsUpTo,
  ink: "voltage",
  anchor: "middle",
})

const suggested: Schemas["SweepData"] = {
  x: { kind: "voltage", subject: "IN", from: 0, to: 10, step: 1 },
  traces: null,
  isEnabled: false,
}

const namesOfKinds = {
  voltage: ["IN", "V"],
  temperature: ["Temperature", "°C"],
  signalVoltage: ["IN amplitude", "V"],
} as Record<string, [string, string]>

const valuesOf = ({
  kind,
  from,
  to,
  step,
  points,
  isLogarithmic,
  values,
}: Schemas["SweepAxisData"]): Schemas["SweepAxisValues"] => ({
  name: namesOfKinds[kind][0],
  unit: namesOfKinds[kind][1],
  // As the backend does: by points both ends are in it.
  values: values
    ? [...values].sort((a, b) => a - b)
    : points != null
      ? Array.from({ length: points }, (_, k) =>
          k === points - 1
            ? to
            : Number(
                (isLogarithmic
                  ? from * (to / from) ** (k / (points - 1))
                  : from + ((to - from) * k) / (points - 1)
                ).toPrecision(12)
              )
        )
      : Array.from(
          { length: Math.floor((to - from) / step) + 1 },
          (_, k) => from + k * step
        ),
})

function sweepSetup(version: Version): Schemas["SweepSetup"] {
  const { bench } = measured(version, null)
  const sweep = version.bench.sweep ?? suggested
  const problem = sweep.x.to < sweep.x.from ? "IN has to go up." : null
  return {
    bench,
    limits: limitsOf(version),
    sweep,
    problem,
    missing: [],
    channels: version.bench.channels ?? [{ reading: "OUT", isAbsolute: false }],
    inputs: inputsOf(version, sweep),
    x: problem ? null : valuesOf(sweep.x),
    traces: problem || !sweep.traces ? null : valuesOf(sweep.traces),
    options: [
      {
        kind: "voltage",
        subject: "IN",
        opposite: null,
        name: "IN",
        unit: "V",
        from: 0,
        to: 10,
        step: 1,
        traceStep: 5,
      },
      {
        kind: "temperature",
        subject: null,
        opposite: null,
        name: "Temperature",
        unit: "°C",
        from: 0,
        to: 75,
        step: 5,
        traceStep: 25,
      },
    ],
    readings: [
      { group: "nets", name: "OUT", label: "Voltage", unit: "V" },
      { group: "resistors", name: "I(R1)", label: "Current", unit: "A" },
      { group: "resistors", name: "P(R1)", label: "Power", unit: "W" },
    ],
  }
}

const inputsOf = (
  { values, bench }: Version,
  { x, traces }: Schemas["SweepData"]
) => JSON.stringify([values, bench.sources, x, traces, limitsIn(bench)])

/** The temperature adds 1 mV for every degree, so that the traces differ. */
function sweepResult(
  version: Version,
  failed: number[]
): Schemas["SweepResult"] {
  const sweep = version.bench.sweep ?? suggested
  const x = valuesOf(sweep.x)
  const traces = sweep.traces ? valuesOf(sweep.traces) : null
  const r1 = 1000 * parseFloat(version.values.R1)
  const points = (traces?.values ?? [0]).flatMap((degrees) =>
    x.values.map((volts) => ({ volts, amps: volts / (r1 + 1000), degrees }))
  )
  const column = (
    name: string,
    unit: string,
    of: (point: (typeof points)[number]) => number
  ) => ({
    name,
    unit,
    values: points.map((point, k) => (failed.includes(k) ? null : of(point))),
  })
  const exceeded = points.flatMap(({ amps }, k) =>
    checksOf(version.bench, "R1", amps * amps * r1)
      .filter(({ outcome }) => outcome === "exceeded")
      .map((check) => ({ ...check, k }))
  )
  const last = exceeded.at(-1)
  return {
    // Enough for one trace: the power only goes up.
    limits: {
      exceeded: last
        ? [
            {
              part: "R1",
              kind: last.kind,
              unit: last.unit,
              reading: last.reading,
              ranges: [
                {
                  from: exceeded[0].k,
                  to: last.k,
                  worst: last.k,
                  actual: last.actual,
                  allowed: last.allowed,
                  points: exceeded.map(({ actual, allowed }) => ({
                    actual,
                    allowed,
                  })),
                },
              ],
            },
          ]
        : [],
      unknown: [],
      coverage: coverageOf(version.bench),
    },
    version: version.number,
    sweep,
    inputs: inputsOf(version, sweep),
    x,
    traces,
    columns: [
      column("OUT", "V", (p) => 1000 * p.amps + p.degrees / 1000),
      column("I(R1)", "A", (p) => -p.amps),
      column("P(R1)", "W", (p) => p.amps * p.amps * r1),
    ],
    failed: failed.map((point) => ({ point, reason: "It does not add up." })),
    method: {
      simulator: "fake-1",
      tolerances: { relative: 1e-6, volts: 1e-9, amps: 1e-12 },
      balance: { net: "OUT", rest: 0, allowed: 1e-9 },
    },
  }
}

function acSetup(version: Version): Schemas["AcSetupView"] {
  const { bench, limits, options } = sweepSetup(version)
  const ac = version.bench.ac ?? {
    from: 10,
    to: 1e5,
    points: 10,
    isLogarithmic: true,
    excitation: null,
    traces: null,
    hasTraces: true,
  }
  const hasTraces = ac.traces && ac.hasTraces !== false
  return {
    bench,
    limits,
    ac,
    problem: ac.excitation
      ? null
      : "Choose where the signal comes in. There are IN.",
    missing: [],
    inputs: JSON.stringify([version.values, version.bench.sources, ac]),
    frequencies: frequenciesOf(ac).length,
    traces: hasTraces ? valuesOf(ac.traces!) : null,
    options,
    excitations: [{ kind: "voltage", subject: "IN" }],
    readings: [
      { group: "nets", name: "IN", label: "Voltage", unit: "V" },
      { group: "nets", name: "OUT", label: "Voltage", unit: "V" },
      { group: "resistors", name: "I(R1)", label: "Current", unit: "A" },
    ],
    channels:
      version.bench.acChannels ??
      (ac.excitation
        ? [
            { reading: "OUT", reference: "IN", quantity: "gain" },
            { reading: "OUT", reference: "IN", quantity: "phase" },
          ]
        : []),
  }
}

/** As the backend does: points per decade, or linear that many with both ends. */
const frequenciesOf = ({
  from,
  to,
  points,
  isLogarithmic,
}: Schemas["AcData"]) =>
  isLogarithmic === false
    ? Array.from(
        { length: points },
        (_, k) => from + ((to - from) * k) / (points - 1)
      )
    : Array.from(
        { length: Math.round(Math.log10(to / from) * points) + 1 },
        (_, k) => from * 10 ** (k / points)
      )

/** A low-pass at 1 kHz, whatever it is a ratio of. The gain falls 1 dB for every degree. */
function acResult(
  version: Version,
  failed: number[],
  cutoff: Schemas["CutoffReference"] | null
): Schemas["AcResult"] {
  const { ac, channels, inputs, traces } = acSetup(version)
  const frequencies = frequenciesOf(ac)
  const ratios = new Map(
    channels.map(({ reading, reference }) => [
      `${reading} ${reference}`,
      { reading, reference: reference ?? null },
    ])
  )
  return {
    version: version.number,
    ac,
    inputs,
    frequencies,
    traces,
    responses: [...ratios.values()].map((ratio) => ({
      ...ratio,
      unit: "",
      traces: (traces?.values ?? [0]).map((degrees, k) => {
        if (failed.includes(k)) {
          return {
            gain: null,
            magnitude: null,
            phase: null,
            unwrappedPhase: null,
            groupDelay: null,
            cutoff: null,
            cutoffProblem: null,
            warnings: [],
          }
        }
        const phase = frequencies.map(
          (hertz) => (-Math.atan(hertz / 1000) * 180) / Math.PI
        )
        const gain = frequencies.map(
          (hertz) => -10 * Math.log10(1 + (hertz / 1000) ** 2) - degrees
        )
        return {
          gain,
          magnitude: gain.map((level) => 10 ** (level / 20)),
          phase,
          unwrappedPhase: phase,
          groupDelay: frequencies.map(
            (hertz) => 1 / (2000 * Math.PI) / (1 + (hertz / 1000) ** 2)
          ),
          cutoff: cutoff && cutoffFrom(cutoff.hertz ?? frequencies[0], degrees),
          cutoffProblem: null,
          warnings: [],
        }
      }),
    })),
    failed: failed.map((trace) => ({ trace, reason: "It does not add up." })),
    cutoff,
    method: null,
  }
}

const square: Schemas["WaveformData"] = {
  type: "square",
  low: 0,
  high: 10,
  hertz: 1000,
  rise: 1e-6,
  fall: 1e-6,
  dutyCycle: 50,
  delay: 0,
}

function transientSetup(version: Version): Schemas["TransientSetupView"] {
  const { bench, limits, options, readings } = sweepSetup(version)
  const transient = version.bench.transient ?? { signals: [] }
  const signals = transient.signals.filter(({ waveform }) => waveform)
  const stop = transient.stop ?? (signals.length > 0 ? 0.003 : null)
  const maxStep = transient.maxStep ?? 1e-6
  const { traces, hasTraces } = transient
  return {
    bench,
    limits,
    transient,
    problem: stop === null ? "Give a stop, or a source a signal." : null,
    missing: [],
    inputs: JSON.stringify([version.values, version.bench.sources, transient]),
    time:
      stop === null
        ? null
        : {
            start: transient.start ?? 0,
            stop,
            maxStep,
            steps: Math.round(stop / maxStep),
          },
    traces: traces && hasTraces !== false ? valuesOf(traces) : null,
    options: [
      ...signals.map(({ subject }) => ({
        kind: "signalVoltage" as const,
        subject,
        opposite: null,
        name: `${subject} amplitude`,
        unit: "V",
        from: 1,
        to: 2,
        step: 1,
        traceStep: 1,
      })),
      ...options,
    ],
    sources: [
      {
        kind: "voltage",
        subject: "IN",
        rest: 11,
        waveforms: [
          {
            type: "sine",
            offset: 11,
            amplitude: 1,
            hertz: 1000,
            phase: 0,
            delay: 0,
          },
          square,
        ],
      },
      {
        kind: "current",
        subject: "I1",
        rest: 0,
        waveforms: [{ type: "sine", offset: 0, amplitude: 1e-3, hertz: 1000 }],
      },
    ],
    previews: transient.signals.map(() => ({
      seconds: [0, 1e-6, 0.0005, 0.000501, 0.003],
      values: [0, 10, 10, 0, 0],
      shortestEdge: 1e-6,
    })),
    spectrum: {
      setup: version.bench.spectrum ?? {},
      ...spectrumPart(version.bench.spectrum ?? {}, stop),
    },
    readings: [
      { group: "nets", name: "IN", label: "Voltage", unit: "V" },
      ...readings,
    ],
    channels: version.bench.transientChannels ?? [
      ...(signals.length > 0 ? [{ reading: "IN", isAbsolute: false }] : []),
      { reading: "OUT", isAbsolute: false },
    ],
  }
}

/** The last periods of 1 kHz, at most 20, or why there are too few. */
function spectrumPart(
  { periods, endsAt, upTo, window }: Schemas["SpectrumData"],
  stop: number | null
): Pick<Schemas["SpectrumSetupView"], "stretch" | "problem"> {
  const to = endsAt ?? stop ?? 0
  const count = periods ?? Math.min(20, Math.round(to * 1000))
  return count < 4
    ? {
        stretch: null,
        problem: {
          message: "A spectrum needs at least 4 periods, and there are 3.",
          stop: 0.03,
          maxStep: null,
        },
      }
    : {
        stretch: {
          earliest: 0,
          from: to - count / 1000,
          to,
          periods: count,
          tones: [1000],
          upTo: upTo ?? 10_000,
          window: window ?? "blackmanHarris",
          spacing: 1000 / count,
        },
        problem: null,
      }
}

/** 1 V RMS of 1 kHz with H2 at -60 dBc and H3 at -40 dBc, and 1 % more H3 in every next trace. It is known down to -100 dBc. */
function fakeSpectrum(trace: number, isSettled: boolean): CurveSpectrum {
  const third = 0.01 * (trace + 1)
  const levels: Record<number, number> = { 1: 1, 2: 0.001, 3: third }
  const decibels = (rms: number) => 20 * Math.log10(rms)
  return {
    values: spectrumHertz.map((hertz) => levels[hertz / 1000] ?? 1e-6),
    direct: 5,
    reference: { hertz: 1000, rms: 1, isSignal: true },
    harmonics: [2, 3, 4, 5, 6, 7, 8, 9, 10].map((number) => ({
      number,
      hertz: 1000 * number,
      rms: levels[number] ?? null,
      decibels: decibels(levels[number] ?? 1e-5),
    })),
    distortion: {
      percent: 100 * Math.hypot(0.001, third),
      isBelowLimit: false,
    },
    limit: 1e-5,
    isSettled,
    peaks: [1, 3, 2].map((number) => ({
      hertz: 1000 * number,
      rms: levels[number],
      decibels: decibels(levels[number]),
      harmonic: number,
    })),
    warnings: isSettled
      ? []
      : ["The THD still changes: 1 % in the first half and 2 % in the last."],
  }
}

type CurveSpectrum = Schemas["CurveSpectrum"]

const spectrumHertz = Array.from({ length: 200 }, (_, k) => 50 * (k + 1))

/**
 * IN goes from 0 to 10 V at 1 ms, and has a peak of 20 V that is in no summary but as its highest value. OUT is a tenth of
 * that, and 1 V more for every 50 degrees. Every trace has its own times.
 */
function transientResult(
  version: Version,
  failed: number[],
  window: Schemas["TransientWindow"] | null,
  limits: Schemas["TransientLimits"],
  isSettled: boolean
): Schemas["TransientResult"] {
  const { transient, inputs, time, traces, channels, spectrum } =
    transientSetup(version)
  const isVerified = transient.isVerified !== false && window === null
  return {
    version: version.number,
    transient,
    inputs,
    time: time!,
    traces,
    readings: channels.map(({ reading }) => ({
      reading,
      unit: reading.startsWith("I(") ? "A" : "V",
    })),
    curves: (traces?.values ?? [0]).map((degrees, trace) => {
      if (failed.includes(trace)) {
        return {
          steps: 0,
          isSummary: false,
          seconds: [],
          curves: [],
          notVerified: null,
        }
      }
      const step = window ? 1e-6 : 1e-5 * (trace + 1)
      const [from, to] = window ? [window.from, window.to] : [0, time!.stop]
      const seconds = [
        ...new Set([
          ...Array.from(
            { length: Math.round((to - from) / step) + 1 },
            (_, k) => Number((from + k * step).toPrecision(12))
          ),
          ...(from <= 0.00205 && to >= 0.00205 ? [0.00205] : []),
        ]),
      ].sort((a, b) => a - b)
      const inAt = (at: number) => (at === 0.00205 ? 20 : at < 1e-3 ? 0 : 10)
      return {
        steps: 3000,
        isSummary: window === null,
        seconds,
        curves: channels.map(({ reading }) => {
          const values = seconds.map((at) =>
            reading === "IN" ? inAt(at) : inAt(at) / 10 + degrees / 50
          )
          const extreme = (value: number) => ({
            value,
            seconds: seconds[values.indexOf(value)],
          })
          return {
            values,
            min: extreme(Math.min(...values)),
            max: extreme(Math.max(...values)),
            accuracy: isVerified
              ? {
                  within: reading === "IN" ? 1e-6 : 0.015,
                  seconds: 1e-3,
                  isPoor: false,
                }
              : null,
            measurements: {
              from: 0.002,
              to: 0.003,
              peakToPeak: Math.max(...values) - Math.min(...values),
              mean: 5 + trace,
              rms: 7,
              hertz: 1000,
              period: 0.001,
              dutyCycle: 50,
              rise: 8.2e-7 * (trace + 1),
              fall: 8.15e-7,
              overshoot: 0.04,
              undershoot: null,
            },
            warnings: [],
          }
        }),
        notVerified: null,
      }
    }),
    failed: failed.map((trace) => ({ trace, reason: "It does not add up." })),
    method: null,
    limits: window ? null : limits,
    spectrum: window
      ? null
      : {
          setup: spectrum.setup,
          traces: (traces?.values ?? [0]).map((_, trace) => ({
            stretch: failed.includes(trace) ? null : spectrum.stretch,
            problem: spectrum.problem,
            hertz: spectrum.stretch ? spectrumHertz : [],
            curves: channels.flatMap(() =>
              spectrum.stretch ? [fakeSpectrum(trace, isSettled)] : []
            ),
            warnings: [],
          })),
        },
  }
}

/** Five moments, 10 µs apart. Through R1 runs 1 mA less at each, so that it turns around halfway. */
function filmOf(
  version: Version,
  at: Schemas["TransientPoint"]
): Schemas["TransientFilm"] {
  const frames = [-2, -1, 0, 1, 2]
  const seconds = frames.map((k) =>
    Number((at.seconds + k * 1e-5).toPrecision(12))
  )
  const amps = frames.map((k) => -k / 1000)
  const volts = frames.map((k) => 5 + k)
  const readings = [
    { name: "OUT", unit: "V", values: volts },
    { name: "I(R1)", unit: "A", values: amps },
  ]
  const drawing = drawingOf(version)
  return {
    version: version.number,
    at,
    from: seconds[0],
    to: seconds[4],
    seconds,
    frame: 2,
    leastAmps: 1e-6,
    things: [
      thingOf("nets", "OUT", [["OUT", "Voltage", volts[2], "V"]]),
      thingOf("resistors", "R1", [["I(R1)", "Current", amps[2], "A"]]),
    ],
    stretches: [
      {
        net: "OUT",
        parts: ["R1", "R2"],
        volts: volts[2],
        amps: 0,
        currentReading: "I(R1)",
      },
    ],
    readings: readings.map(({ name, unit, values }) => ({
      name,
      unit,
      values,
      min: Math.min(...values),
      max: Math.max(...values),
      mean: name === "OUT" ? 5 : 0,
      shape: {
        seconds: [seconds[0], seconds[4]],
        values: [values[0], values[4]],
      },
    })),
    currents: [amps],
    drawing: {
      ...drawing,
      items: [
        ...drawing.items.map((item) =>
          item.type === "path" ? { ...item, stretch: 0 } : item
        ),
        {
          type: "path",
          part: null,
          net: "OUT",
          stretch: 0,
          layer: "currents",
          lines: [
            [
              [13, 4.8],
              [13.5, 5],
              [13, 5.2],
            ],
          ],
          closed: true,
          fill: "current",
          stroke: null,
          strokeWidth: 0,
        },
        reading("currents", [13, 5.6], "888 mA", 0.6),
        reading("voltages", [15, 5.6], "888 V", 0.6),
      ],
    },
  }
}

/** Everything at one frequency of the low-pass, with 1 V on IN. R1 has 1 kΩ for the signal. */
function acPoint(
  version: Version,
  at: Schemas["AcPoint"]
): Schemas["DrawnAcPoint"] {
  const ratio = (hertz: number) => 1 / Math.sqrt(1 + (hertz / 1000) ** 2)
  const degrees = (hertz: number) => (-Math.atan(hertz / 1000) * 180) / Math.PI
  const signals = [
    {
      name: "OUT",
      unit: "V",
      amplitude: ratio,
      phase: degrees,
    },
    {
      name: "I(R1)",
      unit: "A",
      amplitude: (hertz: number) => (ratio(hertz) * hertz) / 1e6,
      phase: (hertz: number) => 90 + degrees(hertz),
    },
  ]
  const [volts, amps] = signals.map(({ amplitude, phase }) => ({
    value: amplitude(at.hertz),
    phase: phase(at.hertz),
  }))
  const hertz = [10, 100, 1e3, 1e4, 1e5]
  const drawing = drawingOf(version)
  return {
    version: version.number,
    at,
    things: [
      thingOf("nets", "OUT", [["OUT", "Voltage", volts.value, "V"]]),
      thingOf("resistors", "R1", [["I(R1)", "Current", amps.value, "A"]]),
    ].map((thing, k) => ({
      ...thing,
      readings: thing.readings.map((reading) => ({
        ...reading,
        phase: [volts, amps][k].phase,
      })),
    })),
    stretches: [
      {
        net: "OUT",
        parts: ["R1", "R2"],
        volts: volts.value,
        amps: amps.value,
        currentReading: "I(R1)",
        voltsPhase: volts.phase,
        ampsPhase: amps.phase - 180,
        currentInto: "R1",
      },
    ],
    shapes: signals.map(({ name, unit, amplitude, phase }) => ({
      name,
      unit,
      hertz,
      amplitude: hertz.map(amplitude),
      phase: hertz.map(phase),
      point: 2,
    })),
    drawing: {
      ...drawing,
      items: [
        ...drawing.items.map((item) =>
          item.type === "path" ? { ...item, stretch: 0 } : item
        ),
        reading("voltages", [15, 5.6], `${volts.value.toFixed(4)} V~`, 0.6),
      ],
    },
  }
}

/** Of the low-pass, with the gain at a frequency as the reference. */
function cutoffFrom(hertz: number, less: number): Schemas["Cutoff"] {
  const power = 1 + (hertz / 1000) ** 2
  const gain = -10 * Math.log10(power) - less
  return {
    gain,
    hertz,
    level: gain - 10 * Math.log10(2),
    points: [1000 * Math.sqrt(2 * power - 1)],
    notes: [`No −3 dB point below ${hertz} Hz.`],
  }
}

function thingOf(
  group: Schemas["ReadingGroup"],
  name: string,
  readings: [name: string, label: string, value: number, unit: string][]
): Schemas["MeasuredThing"] {
  const isPart = group === "resistors"
  return {
    group,
    name,
    part: isPart ? name : null,
    net: isPart ? null : name,
    readings: readings.map(([name, label, value, unit]) => ({
      name,
      label,
      value,
      unit,
    })),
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

const limitsIn = ({ limitSets, chosenLimits }: Bench) => [
  limitSets,
  chosenLimits,
]

/** What both resistors can have. A real one has no peak current, but the viewer does not know that. */
const kindsOfResistor: Schemas["LimitKind"][] = [
  "power",
  "voltage",
  "peakForwardCurrent",
]

const setFor = ({ limitSets, chosenLimits }: Bench, reference: string) =>
  limitSets[chosenLimits[reference] ?? ""]

/** Only of the power. */
function checksOf(
  bench: Bench,
  part: string,
  actual: number
): Schemas["LimitCheck"][] {
  return (setFor(bench, part)?.limits ?? [])
    .filter(({ kind }) => kind === "power")
    .map(({ kind, max: allowed, at }) => {
      const isExceeded = actual > allowed
      const isUnknown = !isExceeded && at?.of === "case"
      return {
        part,
        kind,
        unit: "W",
        reading: `P(${part})`,
        actual,
        allowed,
        share: actual / allowed,
        outcome: isExceeded ? "exceeded" : isUnknown ? "unknown" : "within",
        reason: isUnknown ? "The case is not known." : null,
      }
    })
}

const coverageOf = (bench: Bench): Schemas["LimitCoverage"] => ({
  partsWithLimits: ["R1", "R2"].filter((part) => setFor(bench, part)).length,
  parts: 2,
  warnings: [],
})

const limitsOf = ({
  number: version,
  values,
  bench,
}: Version): Schemas["LimitsView"] => ({
  version,
  sets: Object.entries(bench.limitSets).map(([name, set]) => ({ name, set })),
  parts: ["R1", "R2"].map((reference) => {
    const chosen = bench.chosenLimits[reference] ?? null
    const set = setFor(bench, reference)
    return {
      reference,
      value: values[reference],
      package: "1206",
      set: set ? chosen : null,
      chosen,
      assumption: null,
      warning: chosen && !set ? `There are no limits called ${chosen}.` : null,
      kinds: kindsOfResistor,
      notSet: kindsOfResistor.filter(
        (kind) => !set?.limits.some((limit) => limit.kind === kind)
      ),
    }
  }),
})
