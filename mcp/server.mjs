#!/usr/bin/env node
// MCP server that lets an AI agent inspect and edit the layout open in the browser editor.
//
// Claude Code starts this over stdio (see .mcp.json), one per session. The editor page connects to
// the WebSocket below, of one of them (see "Bridge to the editor page"); every tool call is forwarded to the page, which applies it to its own state (with undo)
// and answers. The browser stays the single source of truth, so nothing here keeps layout state.
//
// stdout belongs to the MCP protocol: log to stderr only.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { WebSocket, WebSocketServer } from 'ws'
import { z } from 'zod'

// Fixed: the editor page, also the published one, connects to this port (src/agent/agentBridge.ts).
// MANHATTAN_BRIDGE_PORT changes it, for tests only: the editor keeps connecting to 5174.
const BRIDGE_PORT = Number(process.env.MANHATTAN_BRIDGE_PORT) || 5174
// Pages that may act as the editor: the local dev server, plus the published GitHub Pages site.
// MANHATTAN_ALLOWED_ORIGINS (comma separated) replaces the published-site entry.
const ALLOWED_ORIGINS = (process.env.MANHATTAN_ALLOWED_ORIGINS ?? 'https://vanbassum.github.io')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)
const isAllowedOrigin = (origin) =>
  !origin || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) || ALLOWED_ORIGINS.includes(origin)
const REQUEST_TIMEOUT_MS = 30_000
const log = (...args) => console.error('[manhattan-mcp]', ...args)

// ---------- Bridge to the editor page ----------
//
// Every Claude Code session runs a server of its own, and they all share the one editor. The first
// to get the port is the hub: the editor connects to it. The others connect to the hub as peers, on
// PEER_PATH, and send their tool calls through it; the hub passes each to the editor and the answer
// back. When the hub's session ends, a peer takes the port and the editor reconnects to it.

const PEER_PATH = '/peer'
// A browser page always sends an Origin; a peer, a Node process, sends none. So no page can pose as a peer.
const isPeerRequest = (request) => request.url === PEER_PATH && !request.headers.origin
/** How long a peer waits before trying to become the hub, or to join the new one, once its hub is gone. */
const REJOIN_MS = 300
/** A peer waits a little longer than the hub, so the hub's own timeout reaches it as an answer. */
const PEER_TIMEOUT_MS = REQUEST_TIMEOUT_MS + 5_000

/** 'hub' while this server holds the port, 'peer' while it works through another session's hub, else null. */
let role = null
/** The hub's socket, while a peer. */
let hub = null

// Every open editor tab stays connected (closing one would make it reconnect and push the other
// out, endlessly); commands go to the tab that connected most recently.
const editors = []
const activeEditor = () => editors[editors.length - 1] ?? null
let nextId = 1
/** Requests sent to an editor or to the hub, by id, each with the socket that owes the answer. */
const pending = new Map()

function startBridge() {
  const bridge = new WebSocketServer({
    host: '127.0.0.1',
    port: BRIDGE_PORT,
    // Only known pages may act as the editor: a page that connects gets to answer the agent's tool calls.
    verifyClient: ({ origin, req }) => (req.url === PEER_PATH ? isPeerRequest(req) : isAllowedOrigin(origin)),
  })
  bridge.on('listening', () => {
    role = 'hub'
    log(`bridge listening on port ${BRIDGE_PORT}`)
  })
  bridge.on('connection', (socket, request) => (isPeerRequest(request) ? acceptPeer(socket) : acceptEditor(socket)))
  bridge.on('error', (error) => {
    if (error.code !== 'EADDRINUSE') {
      log('bridge error:', error.message)
      return
    }
    bridge.close()
    joinHub()
  })
}

/** Connects to the server that holds the port; when that connection ends, tries to become the hub again. */
function joinHub() {
  const socket = new WebSocket(`ws://127.0.0.1:${BRIDGE_PORT}${PEER_PATH}`)
  socket.on('open', () => {
    hub = socket
    role = 'peer'
    log(`port ${BRIDGE_PORT} is held by another session's server; working through it`)
  })
  socket.on('message', settle)
  // An error is always followed by close.
  socket.on('error', () => {})
  socket.on('close', () => {
    if (hub === socket) {
      hub = null
      role = null
      log('the server this one worked through has stopped; taking over or joining the next one')
    }
    failPending(socket, (command) => `The server of the session this one works through stopped before answering "${command}". Try again.`)
    setTimeout(startBridge, REJOIN_MS + Math.random() * REJOIN_MS)
  })
}

/** Settles the request an answer is for: `{id, result}` or `{id, error}`, from an editor or the hub. */
function settle(data) {
  let message
  try {
    message = JSON.parse(String(data))
  } catch {
    log('ignored a message that is not JSON')
    return
  }
  // A request, not an answer: a server from before peers mistook this one for an editor.
  if (message?.command !== undefined) return
  const request = pending.get(message?.id)
  if (!request) return
  pending.delete(message.id)
  clearTimeout(request.timer)
  if (message.error) request.reject(new Error(message.error))
  else request.resolve(message.result)
}

/** Fails every request `socket` still owes an answer to, now instead of at the timeout. */
function failPending(socket, reason) {
  for (const [id, request] of pending) {
    if (request.socket !== socket) continue
    pending.delete(id)
    clearTimeout(request.timer)
    request.reject(new Error(reason(request.command)))
  }
}

function acceptEditor(socket) {
  editors.push(socket)
  log(`editor connected (${editors.length} open)`)
  socket.on('message', settle)
  socket.on('close', () => {
    editors.splice(editors.indexOf(socket), 1)
    log(`editor disconnected (${editors.length} open)`)
    failPending(socket, (command) => `The editor closed before answering "${command}".`)
  })
}

/** Another session's server: each of its requests goes to the editor as this server's own, and the answer back to it. */
function acceptPeer(socket) {
  log('another session connected')
  socket.on('message', async (data) => {
    let message
    try {
      message = JSON.parse(String(data))
    } catch {
      log('ignored a message from another session that is not JSON')
      return
    }
    const { id, command, args } = message ?? {}
    let answer
    try {
      answer = { id, result: await callEditor(command, args) }
    } catch (error) {
      answer = { id, error: error.message }
    }
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(answer))
  })
  socket.on('close', () => log('another session disconnected'))
}

startBridge()

function callEditor(command, args = {}) {
  const socket = role === 'peer' ? hub : activeEditor()
  if (!socket && role === null) {
    return Promise.reject(new Error('The connection to the editor is still being set up (another session may just have ended). Try again in a moment.'))
  }
  if (!socket) {
    return Promise.reject(
      new Error('The layout editor is not connected. Open it in a browser (pnpm dev, http://localhost:5173) and try again.'),
    )
  }
  const id = nextId++
  const timeout = role === 'peer' ? PEER_TIMEOUT_MS : REQUEST_TIMEOUT_MS
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error(`The editor did not answer "${command}" within ${timeout / 1000} s.`))
    }, timeout)
    pending.set(id, { resolve, reject, timer, socket, command })
    socket.send(JSON.stringify({ id, command, args }))
  })
}

// ---------- Tools ----------

const server = new McpServer({ name: 'manhattan-layout-editor', version: '0.1.0' })

const asText = (result) => ({ content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] })
const asError = (error) => ({ content: [{ type: 'text', text: error.message }], isError: true })

// Every tool works on any open project tab, not only the one shown on screen.
const projectArg = {
  project: z
    .string()
    .optional()
    .describe('project tab to work on, by name or id (see list_projects); default: the tab shown in the editor'),
}

/** Registers a tool that forwards its arguments to the editor and returns the answer as JSON. */
function forward(name, description, inputSchema = {}) {
  server.registerTool(name, { description, inputSchema: { ...inputSchema, ...projectArg } }, async (args) => {
    try {
      return asText(await callEditor(name, args))
    } catch (error) {
      return asError(error)
    }
  })
}

server.registerTool(
  'list_projects',
  {
    description:
      'The project tabs open in the editor: id, name and whether it is the tab shown on screen. Pass a name or id ' +
      'as "project" to any other tool to work on that tab without switching to it.',
    inputSchema: {},
  },
  async () => {
    try {
      return asText(await callEditor('list_projects'))
    } catch (error) {
      return asError(error)
    }
  },
)

const point = { x: z.number().describe('mm'), y: z.number().describe('mm, y points down') }
const rect = z.object({ x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive() })

forward(
  'get_layout',
  'Everything about the current layout, all in millimeters (y points down): nets with their pins, ' +
    'components (position, rotation, body outline, each pin with its net, lead anchor and lead end, and whether ' +
    'the lead end sits on its own island), copper islands as rectangles, and the problems found ' +
    '(open pins, shorted pins, nets too close = islands of different nets overlapping, nets split into pieces). ' +
    'Islands of different nets touch edge to edge without gaps; the isolation cut is burned centered on their ' +
    'shared edge, so the copper is each island shrunk by isolation/2 and a lead end must lie at least isolation/2 ' +
    'inside its island. Layout tools only change geometry; parts and nets change through add_component and the ' +
    'schematic (update_pcb).',
)

server.registerTool(
  'screenshot',
  {
    description:
      'PNG image of the whole layout as drawn in the editor: copper islands with net names, components with ' +
      'references, leads, and dashed lines from leads that miss their island. Use it to judge the layout visually.',
    inputSchema: projectArg,
  },
  async (args) => {
    try {
      const { png } = await callEditor('screenshot', args)
      return { content: [{ type: 'image', data: png, mimeType: 'image/png' }] }
    } catch (error) {
      return asError(error)
    }
  },
)

forward(
  'move_component',
  'Moves and/or rotates a component. x/y is the component center; rotation is in degrees clockwise, any angle. ' +
    'Bent leads move along with the component. Returns the problems after the change.',
  { ref: z.string(), x: z.number().optional(), y: z.number().optional(), rotation: z.number().optional() },
)

forward(
  'set_lead_end',
  'Bends one lead so it ends at the given point (world coordinates, mm). The bend is stored relative to the ' +
    'component, so it follows later moves. Returns the problems after the change.',
  { ref: z.string(), pin: z.string().describe('pin number as in the netlist'), ...point },
)

forward('reset_leads', 'Straightens all leads of a component back to their default position.', { ref: z.string() })

forward(
  'set_island',
  "Replaces a net's copper island with the given rectangles (mm). Rectangles of one island should touch or " +
    'overlap; separate pieces count as a split net. Make neighboring islands of other nets touch (shared edge = ' +
    'cut line) rather than leaving a gap, but never overlap them; keep edges on the snap grid from get_layout ' +
    'settings. Returns the problems after the change.',
  { net: z.string(), rects: z.array(rect).min(1) },
)

forward('move_island', "Shifts a net's whole island by dx, dy (mm).", { net: z.string(), dx: z.number(), dy: z.number() })

forward(
  'batch',
  'Applies several edits in one call, in order, as a single undo step. Each edit is ' +
    '{command, args} where command is move_component, set_lead_end, reset_leads, set_island or move_island ' +
    'and args are that tool\'s arguments. If any edit fails, nothing is changed. Returns the problems after all edits.',
  {
    edits: z
      .array(
        z.object({
          command: z.enum(['move_component', 'set_lead_end', 'reset_leads', 'set_island', 'move_island']),
          args: z.record(z.string(), z.unknown()),
        }),
      )
      .min(1),
  },
)

forward(
  'set_resistor_footprint',
  'Builds every plain resistor (R1, R2, ...; not trimmers or RL loads) as "through-hole" (the netlist footprint) ' +
    'or as a "1206" SMD chip that bridges the cut between the two islands it lies across. Resets those resistors\' bent leads. ' +
    'Does not change the netlist. Can be undone.',
  { footprint: z.enum(['through-hole', '1206']) },
)

forward(
  'set_footprint',
  'Builds the given components with another footprint, e.g. "R1206", "R0805", "R0603", "C1206", "C0805", ' +
    '"R_AXIAL-0.3", "R_AXIAL-0.4", "DO-35_BD1.9-L3.8-P7.62", "DO-41_BD2.7-L5.2-P10.16", "SOD-123_L2.7-W1.6", ' +
    '"CAP-TH_L5.5-W2.5-P5.00", "CAP-TH_BD5.0-P2.00", "CAP-TH_BD6.3-P2.50", "TO-92-3_L4.9-W3.7-P2.54-L", ' +
    '"TO-126-3_L7.6-W2.7-P2.30-L" or "SOT-23-3_L2.9-W1.3". Shape and size are read from the name, so other ' +
    'EasyEDA/KiCad-style names work too. null puts the netlist footprint back. A known footprint whose pin count ' +
    'differs from a component is refused. Nets do not change; bent leads of those components are reset. Can be undone.',
  {
    refs: z.array(z.string()).min(1).describe('component references, e.g. ["R1", "R2"]'),
    footprint: z.string().min(1).nullable().describe('footprint name, or null for the netlist footprint'),
  },
)

forward(
  'get_schematic',
  'The schematic, which decides the nets: every part with its placement and each pin end (x, y in mm, y down, ' +
    '2.54 mm grid) with the net it is on now, all wires (straight segments x1,y1-x2,y2), all net labels (x, y, name) ' +
    'and "shorts": wire groups that carry two different label names. A wire connects where its end meets a pin end, ' +
    'another wire end, or lands on another wire (T-join); crossing wires do not connect. Labels with the same name ' +
    'are connected wherever they are. An unlabelled net is named after its first pin, e.g. "R4.2". A pin marked ' +
    'as left unconnected on purpose (a cross) has noConnect: true; "openPins" lists the pins on no net that are not ' +
    'marked, "wiredNoConnects" the marked pins that are wired after all.',
)

forward(
  'set_schematic',
  'Places component symbols on the schematic, as one undo step. x/y is the symbol origin in mm, y points down; it ' +
    'is snapped to the 2.54 mm grid. rotation is 0, 90, 180 or 270 degrees clockwise. mirrored: true mirrors the ' +
    'symbol left to right before it is rotated (a vertical flip is mirrored plus 180). Symbols are drawn with their ' +
    'pins at multiples of 2.54 mm from the origin: two-pin parts horizontal (pin 1 left; diodes have the cathode, ' +
    'pin 1, on the right), NPN transistors with the base left, collector up and emitter down (PNP: emitter up), ' +
    'trimmers with the wiper pin pointing down. Wire ends and labels on a moved part\'s pins go along. noConnects ' +
    'lists the part\'s pins left unconnected on purpose, drawn with a cross so the electrical check accepts them ' +
    '(omit to keep the marks it has, [] for none). Components not listed keep their place. Returns the schematic as ' +
    'get_schematic does.',
  {
    placements: z
      .array(
        z.object({
          ref: z.string(),
          x: z.number(),
          y: z.number(),
          rotation: z.number().optional(),
          mirrored: z.boolean().optional(),
          noConnects: z.array(z.string()).optional().describe('pin numbers left unconnected on purpose, e.g. ["1"]'),
        }),
      )
      .min(1),
  },
)

forward(
  'get_definitions',
  'The project\'s component definitions and which part uses which. A definition is {name, pins: [{number, name?}], ' +
    'symbol: {pins: [{number, x, y, dx, dy}], graphics, label: {x, y}}, footprints: {<footprint name>: {shape, body: ' +
    '{x, y, w, h}, pins: [{number, x, y, dx, dy}], leadLength, maxLeadLength, led?}}}, all in mm, y down. Symbol pin ' +
    'ends sit on the 2.54 mm grid; (dx, dy) is the direction a wire leaves the pin. graphics are {type: "line", points}, ' +
    '{type: "polygon", points, fill: "solid"|"none"}, {type: "rect", x, y, w, h, fill: "solid"|"body"|"power"|"open"|' +
    '"box"|"none"} (body = resistor blue, power = red for high-power parts, box = IC body), {type: "circle", x, y, r, ' +
    'fill}, {type: "text", x, y, text, anchor: "start"|"middle"|"end", style: "pin-number"|"mark"}. Footprint shape ' +
    'is one of axial, radial, smd, to92, to126, trimmer, dip, row and decides how the body is drawn on the PCB.',
)

forward(
  'set_definition',
  'Adds or replaces a component definition in the project (format as get_definitions describes), as one undo step. ' +
    'Copy an existing one and change it, e.g. a resistor with fill "power". Every footprint must have all the ' +
    'symbol\'s pin numbers; a definition that breaks that is refused. Parts use it after assign_definition.',
  { id: z.string().describe('lowercase letters, digits and dashes, e.g. "resistor-power"'), definition: z.record(z.string(), z.unknown()) },
)

forward(
  'assign_definition',
  'Lets parts use a definition from the project, as one undo step. Refused when the definition lacks one of a ' +
    'part\'s pin numbers. A part whose footprint is not in the definition gets it from the built-in templates.',
  { refs: z.array(z.string()).min(1), definition: z.string() },
)

forward(
  'update_pcb',
  'Gives the PCB layout the nets the schematic gives (like the "Update PCB" button), as one undo step. Schematic ' +
    'edits do not change the PCB until then; get_schematic lists the pins connected differently as "pinsNotInPcb" (a net that is only ' +
    'named differently does not count). Islands follow ' +
    'renamed and merged nets; new nets and parts get a spot on the grid. Returns the PCB problems after the update.',
)

const gridPoint = z.tuple([z.number(), z.number()]).describe('[x, y] in mm')

forward(
  'set_wires',
  'Replaces ALL wires of the schematic, as one undo step. Each wire is a polyline [[x, y], [x, y], ...] whose steps ' +
    'are horizontal or vertical; points snap to the 2.54 mm grid. Start and end wires on pin ends from get_schematic. ' +
    'The nets follow from the wires and labels; the PCB takes them over on update_pcb. Returns the schematic as ' +
    'get_schematic does; check "shorts" and each pin\'s net.',
  { wires: z.array(z.array(gridPoint).min(2)) },
)

forward(
  'set_labels',
  'Replaces ALL net labels of the schematic, as one undo step. A label names the net at its point; labels with the ' +
    'same name are connected. GND (and AGND, VSS, ...) is drawn as a ground symbol; symbol "terminal" draws a ' +
    'connection point (circle with a slash) for wires leaving the board; symbol "flag" draws the name in a flag ' +
    'pointing at the wire, for a net that continues elsewhere on the sheet, e.g. feedback. Keep labels for supply, ground, ' +
    'inputs and outputs; nets that are fully wired need none. Returns the schematic as get_schematic does.',
  {
    labels: z.array(
      z.object({
        x: z.number(),
        y: z.number(),
        name: z.string().min(1),
        symbol: z.enum(['net', 'ground', 'power', 'terminal', 'flag']).optional().describe('how it is drawn; default: guessed from the name'),
        rotation: z.number().optional().describe('degrees clockwise, a multiple of 90; at 0 ground points down, power up'),
      }),
    ),
  },
)

forward(
  'set_values',
  'Fills in or corrects component values (e.g. "10k", "BD140"), as one undo step. Use it for parts whose value the ' +
    'netlist export left empty, such as transistors from EasyEDA ("{Value}"): the schematic draws a transistor as PNP ' +
    'when its value is a known PNP type. Values typed here survive a netlist re-import that keeps the layout. ' +
    'Returns every component\'s value.',
  {
    values: z.array(z.object({ ref: z.string(), value: z.string() })).min(1),
  },
)

forward(
  'add_component',
  'Adds a part to the project, as one undo step. Each pin joins the net given for it, or nothing: the PCB netlist ' +
    'gets the net (a new net gets an island) and the schematic a net label on the pin end, so no update_pcb is ' +
    'needed. Leave nets out to wire the part in the schematic instead, then call update_pcb. The symbol goes to x/y ' +
    '(as set_schematic places it) or below the other parts; on the PCB the part gets a spot on the grid. The symbol ' +
    'and footprint follow from definition, or else from the reference prefix, value, footprint name and pin count ' +
    'like imported parts (R = resistor, C = capacitor, D = diode, Q = transistor, ...). Returns the part with its pin ' +
    'ends as get_schematic does, and the PCB problems.',
  {
    ref: z.string().min(1).describe('new, unused reference, e.g. "C5"'),
    value: z.string().optional().describe('e.g. "100n", "BC547"'),
    footprint: z.string().optional().describe('footprint name as set_footprint takes; default: the first of the definition, else guessed'),
    definition: z.string().optional().describe('id of a project definition (see get_definitions) the part uses'),
    pins: z
      .array(z.object({ number: z.string().min(1), net: z.string().optional().describe('net to join; omit for none') }))
      .min(1)
      .optional()
      .describe('the part\'s pins; required unless definition is given, which then supplies them unconnected'),
    x: z.number().optional().describe('schematic symbol origin, mm'),
    y: z.number().optional().describe('schematic symbol origin, mm, y down'),
    rotation: z.number().optional().describe('schematic rotation, 0, 90, 180 or 270'),
    mirrored: z.boolean().optional(),
  },
)

forward(
  'remove_component',
  'Removes parts from the project, as one undo step: from the netlist, the PCB and the schematic, with their ' +
    'trimmer positions in the simulation. A net no remaining part is on goes too, with its island; wires and labels ' +
    'stay in the schematic. Returns the references left and the PCB problems.',
  {
    refs: z.array(z.string().min(1)).min(1).describe('references of the parts to remove, e.g. ["U1"]'),
  },
)

forward(
  'rename_component',
  'Gives a part another reference, as one undo step, everywhere the project names it: netlist, PCB, schematic and ' +
    'trimmer position. Its pins, nets, value and definition stay. The reference prefix decides how a part is ' +
    'simulated (Q = transistor, D = diode, R/C/L = passive), so renaming U1 to D1 lets a two-terminal reference be ' +
    'simulated as a diode. Returns the references and the PCB problems.',
  {
    ref: z.string().min(1).describe('the part\'s reference now, e.g. "U1"'),
    new_ref: z.string().min(1).describe('new, unused reference: letters first, no spaces, e.g. "D1"'),
  },
)

const source =z.discriminatedUnion('shape', [
  z.object({ net: z.string(), shape: z.literal('dc'), volts: z.number() }),
  z.object({ net: z.string(), shape: z.literal('sine'), volts: z.number().describe('peak'), hertz: z.number().positive() }),
  z.object({
    net: z.string(),
    shape: z.literal('square'),
    volts: z.number().describe('peak: the wave swings from -volts to +volts'),
    hertz: z.number().positive(),
    edgeSeconds: z.number().positive().describe('rise and fall time, under half the period'),
  }),
])

forward(
  'get_simulation',
  'The simulation set-up of the schematic (the schematic\'s nets are what gets simulated, with ngspice): its ' +
    'sources (each a voltage from a net to ground: DC, or a square or sine wave, which is 0 V for the operating ' +
    'point), SPICE models by part value, trimmer wiper positions (0 at pin 1, 1 at the far end), the Bode plot\'s ' +
    'sweep ("bode", missing for the default 1 Hz to 10 MHz) and where it breaks the loop for its loop gain ' +
    '("loopBreak", a part pin). "needs" lists ' +
    'the models and trimmer positions the schematic requires and whether they are there; "problems" says why it ' +
    'cannot run yet (empty when it can).',
)

forward(
  'set_simulation',
  'Changes the simulation set-up, as one undo step: "sources" replaces the whole list; "models" and "trimmers" ' +
    'are merged by key, where null removes one. A model is SPICE text starting with ".model <value> NPN|PNP|D(...)" ' +
    'for the part value it serves, e.g. {"BC546": ".model BC546 NPN(IS=... BF=...)"}; ngspice does not know ' +
    'LTspice extras such as Vceo, Icrating or mfg, so leave those out. Returns what get_simulation does.',
  {
    sources: z.array(source).optional().describe('replaces all sources'),
    models: z.record(z.string(), z.string().nullable()).optional().describe('part value -> SPICE model text, or null to remove'),
    trimmers: z.record(z.string(), z.number().min(0).max(1).nullable()).optional().describe('trimmer ref -> wiper position 0..1, or null to remove'),
    bode: z
      .object({ startHertz: z.number().positive(), stopHertz: z.number().positive() })
      .nullable()
      .optional()
      .describe('the frequencies a Bode plot sweeps; null for the default, 1 Hz to 10 MHz'),
    loopBreak: z
      .object({ ref: z.string(), pin: z.string() })
      .nullable()
      .optional()
      .describe(
        'where a Bode plot breaks the feedback loop for its loop gain: a part pin the whole loop passes through, best ' +
          'a high-impedance input the feedback network drives, e.g. the base of the inverting input transistor; null ' +
          'for no loop gain',
      ),
    amplifier: z
      .object({
        profile: z.enum(['audio', 'broadband', 'hf']).optional(),
        output: z.string().optional().describe('the output net'),
        load: z.string().optional().describe('the load resistor, from the output to ground'),
        watts: z.number().positive().optional().describe('the test level into the load'),
        hertz: z.number().positive().optional().describe('the test frequency'),
        ohms: z.number().positive().optional().describe('reference impedance for S-parameters and noise figure'),
        targets: z
          .record(z.string(), z.string().nullable())
          .nullable()
          .optional()
          .describe(
            'report row key -> target, merged by key, null or "" removes one, null for none: "≥ 200k", "≤ 0.01", ' +
              '"< -90" or "10 .. 12", in the unit the report shows the row in (THD in %, slew in V/µs). Keys: ' +
              'offset, idle, quiescent, gain, openLoop, loopGain, low, high, peaking, phaseMargin, gainMargin, crossover, ' +
              'worstPhaseMargin, capacitive, slewUp, slewDown, rise, fall, overshoot, settling, fullPower, clipping, thd, ' +
              'thdN, h2..h10, imd, ip3, noiseOut, noiseIn, snr, dynamicRange, nf, zin, zout, damping, s11, s21, maxWatts, ' +
              'efficiency, "psrr <net>", "supply <net>", "dissipation <ref>"',
          ),
      })
      .nullable()
      .optional()
      .describe("the amplifier test's set-up, changed field by field (the one found when none is stored); null goes back to the one found"),
  },
)

forward(
  'run_simulation',
  'Runs ngspice on the schematic as set up (see get_simulation) and answers with numbers. "operating_point": the ' +
    'DC voltage of every net, what each DC source delivers (amps), and every transistor\'s Vbe, Vce, Ic and Ib ' +
    '(currents into the terminal, so negative for a PNP). "transient": five periods of the slowest wave source; ' +
    'for each net its max, min, peakToPeak and time-weighted average, plus, when "samples" is given, the waveform at ' +
    'that many evenly spaced times (sampleTimes). "bode": the small-signal response to a 1 V sine on the slowest ' +
    'wave source\'s net ("input"), swept over the set-up\'s "bode" range at 20 points per decade; for each net its ' +
    'peakDecibels and peakHertz and, where the sweep reaches them, lowCutoffHertz and highCutoffHertz (-3 dB from the ' +
    'peak); with a loopBreak set, also loopGain: phaseMargin at unityHertz (0 dB crossing) and gainMargin at ' +
    'phaseCrossoverHertz (-180° crossing) where the sweep crosses there, measured by injecting at the break. When ' +
    '"samples" is given, also decibels and degrees (phase) at that many frequencies evenly spaced on a ' +
    'log scale (sampleHertz). Also returns ngspice\'s warnings. Runs in the editor, which ' +
    'loads ngspice on first use (a second or two).',
  {
    analysis: z.enum(['operating_point', 'transient', 'bode']),
    nets: z.array(z.string()).optional().describe('transient and bode only: the nets to report; default all'),
    samples: z.number().int().min(0).max(1000).optional().describe('transient and bode only: samples per net; default none'),
  },
)

forward(
  'duplicate_project',
  'Opens a copy of a project tab, as it is now, in a new tab, which the editor then shows: a project of its own ' +
    'called "<name> (copy)", saved nowhere, with no undo history. Returns the new tab\'s id and name; pass it as ' +
    '"project" to work on the copy.',
)

forward('undo', 'Undoes the last layout change (the same history as Ctrl+Z in the editor).')
forward('redo', 'Redoes the last undone layout change.')

await server.connect(new StdioServerTransport())
log(`ready; waiting for the editor on ws://127.0.0.1:${BRIDGE_PORT}`)
