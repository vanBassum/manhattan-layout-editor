// Runs an AI agent's command, as forwarded by the MCP server (mcp/server.mjs) through agentBridge:
// list_projects and duplicate_project on the editor, every other one on one project tab. Every tool of the server is a
// command here.

import {
  addComponent,
  applyBatch,
  describeProject,
  findProblems,
  layoutBounds,
  moveComponent,
  moveIsland,
  resetLeads,
  setFootprint,
  setIsland,
  setLeadEnd,
  stringArg,
  type Args,
} from './agentCommands'
import { changedSimulation, describeSimulation, runSimulation } from './agentSimulation'
import { buildNetlist, builtProject, checkedDefinition, withAssignedDefinition } from '../model/definitions'
import { chooseResistors } from '../model/layout'
import { withValues } from '../model/netlist'
import { withoutParts, withRenamedPart } from '../model/parts'
import {
  agentPlacements,
  labelsFromAgent,
  pinsWithOtherNet,
  placedParts,
  projectSchematicNets,
  unconnectedPins,
  wiredNoConnects,
  wiresFromPolylines,
  withPlacementChanges,
  withSchematicNets,
} from '../model/schematic'
import type { BuiltProject, Layout, Project, Rect, Schematic } from '../model/types'
import { snapshotOf, type Snapshot } from '../model/undoHistory'

/** What every edit returns: the problems left in the PCB. */
const projectProblems = (project: Project) => ({ problems: findProblems(builtProject(project)) })

/** The tab a command works on, and what the editor does for it. */
export interface AgentTab {
  /** As stored, not built. */
  project: Project
  /** Applies an undoable change; returns the changed project. */
  change: (changes: Partial<Snapshot>) => Project
  /** Undo or redo; returns the project after it. */
  step: (direction: 'undo' | 'redo') => Project
  /** PNG (base64) of the layout as drawn, within `bounds`. */
  screenshot: (project: BuiltProject, bounds: Rect) => Promise<string>
}

/** The open tabs, and how to work on one of them. */
export interface AgentEditor {
  tabs: { id: string; name: string }[]
  shownId: string
  tab: (id: string) => AgentTab
  /** Opens a copy of tab `id`'s project in a new tab, which is then shown; returns the new tab. */
  duplicate: (id: string) => { id: string; name: string }
}

/** The tab a command is for: its "project" argument, a tab id or name, else the shown tab. */
export function agentTargetId(tabs: { id: string; name: string }[], shownId: string, wanted: unknown): string {
  if (wanted === undefined || wanted === '') return shownId
  const name = String(wanted)
  const byId = tabs.find((t) => t.id === name)
  if (byId) return byId.id
  const byName = tabs.filter((t) => t.name.toLowerCase() === name.toLowerCase())
  if (byName.length === 1) return byName[0].id
  const known = tabs.map((t) => `${t.name} (${t.id})`).join(', ')
  throw new Error(`${byName.length > 1 ? 'Several' : 'No'} projects named "${name}"; use the id. Open: ${known}`)
}

/** What an agent needs to draw wires: every pin end with its schematic net, the wires and labels, shorts, and what the PCB does not have yet. */
function describeSchematic(project: Project) {
  const { schematic } = project
  const { netlist, conflicts } = projectSchematicNets(project)
  const built = buildNetlist(netlist, project.definitions)
  return {
    units: 'mm; x to the right, y down; grid 2.54',
    parts: placedParts(schematic.placements, built).map(({ component, placement, pins }) => ({
      value: component.value,
      ...placement,
      pins: pins.map((end, k) => ({
        pin: component.pins[k].number,
        net: component.pins[k].net,
        x: end.x,
        y: end.y,
        ...(placement.noConnects?.includes(component.pins[k].number) ? { noConnect: true } : {}),
      })),
    })),
    wires: schematic.wires,
    labels: schematic.labels,
    shorts: conflicts.map((c) => c.names),
    openPins: unconnectedPins(netlist, schematic.placements),
    wiredNoConnects: wiredNoConnects(netlist, schematic.placements),
    pinsNotInPcb: pinsWithOtherNet(project.netlist, netlist),
  }
}

/** A command that changes only the layout. `edit` gets the project as built; the agent gets the problems after the change. */
const layoutEdit =
  (edit: (current: BuiltProject, args: Args) => Layout) =>
  (tab: AgentTab, args: Args) => {
    const layout = edit(builtProject(tab.project), args)
    return projectProblems(tab.change({ layout }))
  }

/** The schematic with one part of it replaced, as an undoable change; the agent gets the result as get_schematic does. */
const schematicEdit =
  (edit: (project: Project, args: Args) => Partial<Schematic>) =>
  (tab: AgentTab, args: Args) => {
    const schematic = { ...tab.project.schematic, ...edit(tab.project, args) }
    return describeSchematic(tab.change({ schematic }))
  }

const COMMANDS: Record<string, (tab: AgentTab, args: Args) => unknown> = {
  get_layout: (tab) => describeProject(builtProject(tab.project)),
  screenshot: (tab) => {
    const current = builtProject(tab.project)
    const bounds = layoutBounds(current)
    if (!bounds) throw new Error('Nothing to draw')
    return tab.screenshot(current, bounds).then((png) => ({ png }))
  },
  undo: (tab) => projectProblems(tab.step('undo')),
  redo: (tab) => projectProblems(tab.step('redo')),

  move_component: layoutEdit(moveComponent),
  set_lead_end: layoutEdit(setLeadEnd),
  reset_leads: layoutEdit(resetLeads),
  set_island: layoutEdit(setIsland),
  move_island: layoutEdit(moveIsland),
  batch: layoutEdit(applyBatch),
  set_resistor_footprint: (tab, args) => {
    if (args.footprint !== 'through-hole' && args.footprint !== '1206') throw new Error('"footprint" must be "through-hole" or "1206"')
    return projectProblems(tab.change(chooseResistors(tab.project, args.footprint)))
  },
  set_footprint: (tab, args) => projectProblems(tab.change(setFootprint(tab.project, args))),

  get_schematic: (tab) => describeSchematic(tab.project),
  set_schematic: schematicEdit((project, args) =>
    withPlacementChanges(project.schematic, builtProject(project).netlist, agentPlacements(project.netlist, args.placements, project.schematic.placements)),
  ),
  set_wires: schematicEdit((_, args) => ({ wires: wiresFromPolylines(args.wires) })),
  set_labels: schematicEdit((_, args) => ({ labels: labelsFromAgent(args.labels) })),
  update_pcb: (tab) => projectProblems(tab.change(snapshotOf(withSchematicNets(tab.project)))),

  get_definitions: ({ project }) => ({
    definitions: project.definitions ?? {},
    parts: project.netlist.components.map((c) => ({ ref: c.ref, value: c.value, definition: c.definition, footprint: c.footprint })),
  }),
  set_definition: (tab, args) => {
    const id = stringArg(args, 'id')
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error('"id" must be lowercase letters, digits and dashes, e.g. "lm1875"')
    const definitions = { ...tab.project.definitions, [id]: checkedDefinition(args.definition) }
    // Parts already using the definition must keep all their pins in it.
    const users = tab.project.netlist.components.filter((c) => c.definition === id)
    buildNetlist({ ...tab.project.netlist, components: users }, definitions)
    tab.change({ definitions })
    return { id, definitions: Object.keys(definitions) }
  },
  assign_definition: (tab, args) => {
    const netlist = withAssignedDefinition(tab.project.netlist, tab.project.definitions, args.refs, args.definition)
    tab.change({ netlist })
    return { parts: netlist.components.map((c) => ({ ref: c.ref, definition: c.definition })) }
  },
  set_values: (tab, args) => {
    const netlist = withValues(tab.project.netlist, args.values)
    tab.change({ netlist })
    return { components: netlist.components.map((c) => ({ ref: c.ref, value: c.value })) }
  },
  get_simulation: (tab) => describeSimulation(tab.project),
  set_simulation: (tab, args) => describeSimulation(tab.change({ simulation: changedSimulation(tab.project, args) })),
  run_simulation: (tab, args) => runSimulation(tab.project, args),

  add_component: (tab, args) => {
    const updated = tab.change(addComponent(tab.project, args))
    const part = describeSchematic(updated).parts.find((p) => p.ref === args.ref)
    return { part, ...projectProblems(updated) }
  },
  remove_component: (tab, args) => {
    const refs = args.refs
    if (!Array.isArray(refs) || refs.length === 0 || refs.some((ref) => typeof ref !== 'string')) {
      throw new Error('"refs" must be a non-empty array of component references')
    }
    const updated = tab.change(snapshotOf(withoutParts(tab.project, refs as string[])))
    return { components: updated.netlist.components.map((c) => c.ref), ...projectProblems(updated) }
  },
  rename_component: (tab, args) => {
    const updated = tab.change(snapshotOf(withRenamedPart(tab.project, stringArg(args, 'ref'), stringArg(args, 'new_ref'))))
    return { components: updated.netlist.components.map((c) => c.ref), ...projectProblems(updated) }
  },
}

const listProjects = (editor: AgentEditor) => ({
  projects: editor.tabs.map((t) => ({ id: t.id, name: t.name, shown: t.id === editor.shownId })),
})

/** The commands this module runs; the MCP server offers the same ones (see agentDispatch.test.ts). */
export const AGENT_COMMANDS = ['list_projects', 'duplicate_project', ...Object.keys(COMMANDS)]

export function runAgentCommand(command: string, args: Args, editor: AgentEditor): unknown {
  if (command === 'list_projects') return listProjects(editor)
  if (command === 'duplicate_project') return { project: editor.duplicate(agentTargetId(editor.tabs, editor.shownId, args.project)) }
  if (!Object.hasOwn(COMMANDS, command)) throw new Error(`Unknown command "${command}"`)
  const tab = editor.tab(agentTargetId(editor.tabs, editor.shownId, args.project))
  return COMMANDS[command](tab, args)
}
