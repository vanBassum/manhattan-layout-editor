import { vi } from "vitest"

import type { Schemas } from "@/api/client"

type Values = Record<string, string>

interface Project {
  id: string
  name: string
}

interface Version {
  number: number
  parent: number | null
  summary: string
  values: Values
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
  /** How long after signing out the session is gone, in ms. With 0 that is before the answer. */
  signOutDelay = 0
  connections: Schemas["AiConnectionSummary"][] = []
  /** They all have the same design. */
  projects = [{ id: "p1", name: "Divider" }]

  private readonly versions: Version[] = [
    { number: 1, parent: null, summary: "Draw it", values: values("10k") },
  ]
  private current = 1
  private readonly streams = new Set<FakeEventSource>()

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
    this.commit(`R1 is ${value}`, { ...this.design.values, R1: value })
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

  private commit(summary: string, newValues: Values) {
    const number = this.versions.length + 1
    this.versions.push({
      number,
      parent: this.current,
      summary,
      values: newValues,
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
    if (request.method === "POST") {
      return this.change(path, await request.json())
    }
    const shown = this.versionOf(
      Number(url.searchParams.get("version") ?? this.current)
    )
    switch (path) {
      case "versions":
        return Response.json(this.history(project))
      case "schematic":
        return Response.json(schematicOf(shown))
      case "board":
        return Response.json(boardOf(shown))
      case "schematic/drawing":
      case "board/drawing":
        return Response.json(drawingOf(shown))
      default:
        return refuse(404, `There is nothing at ${path}.`)
    }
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
      const edits = body.edits as Schemas["DesignEditSetValue"][]
      const changed = edits.map((edit) => [edit.reference, edit.value])
      this.commit(body.summary, {
        ...this.design.values,
        ...Object.fromEntries(changed),
      })
    } else if (path === "undo") {
      this.moveTo(this.design.parent!)
    } else if (path === "redo") {
      this.moveTo(this.redoTo!)
    } else {
      const number = Number(path.split("/")[1])
      this.commit(`Back to version ${number}`, this.versionOf(number).values)
    }
    return Response.json(statusOf(this.design))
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

const schematicOf = (version: Version): Schemas["SchematicView"] => ({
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
    footprint: "1206",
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

const boardOf = (version: Version): Schemas["BoardView"] => ({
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
  partsNotOnBoard: [],
})

const drawingOf = (version: Version): Schemas["DrawingView"] => ({
  // Every version is a bit larger than the one before.
  bounds: [6, 2, 18 + version.number, 6],
  items: [
    {
      type: "path",
      part: null,
      net: "OUT",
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
      layer: "netNames",
      position: [15, 4.5],
      text: "OUT",
      size: 0.6,
      ink: "netName",
      anchor: "middle",
    },
    ...parts.map(({ reference, x }) => ({
      type: "circle" as const,
      part: reference,
      net: null,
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
      layer: "references" as const,
      position: [x, 4],
      text: `${reference} ${version.values[reference]}`,
      size: 0.6,
      ink: "text" as const,
      anchor: "start" as const,
    })),
  ],
})
