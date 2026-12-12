// Removing and renaming parts. A project keeps a part by its reference in several places: the
// netlist, the PCB and schematic placements, and in the simulation a trimmer's wiper position and
// the pin where a Bode plot breaks the loop.
// These keep them all in step.

import { naturalCompare } from './netlist'
import type { Project, Simulation } from './types'

function requireParts(project: Project, refs: string[]) {
  const unknown = refs.filter((ref) => !project.netlist.components.some((c) => c.ref === ref))
  if (unknown.length) {
    throw new Error(`No component ${unknown.map((r) => `"${r}"`).join(', ')}. Known: ${project.netlist.components.map((c) => c.ref).join(', ')}`)
  }
}

/**
 * The simulation with each part ref in it, of a trimmer position or the loop break, passed through
 * `rename`; one it maps to undefined is dropped.
 */
function withTrimmerRefs(simulation: Simulation | undefined, rename: (ref: string) => string | undefined): Simulation | undefined {
  if (!simulation) return simulation
  const { trimmers: positions, loopBreak, ...rest } = simulation
  const trimmers: Record<string, number> = {}
  for (const [ref, position] of Object.entries(positions ?? {})) {
    const next = rename(ref)
    if (next !== undefined) trimmers[next] = position
  }
  const breakRef = loopBreak && rename(loopBreak.ref)
  return {
    ...rest,
    ...(positions ? { trimmers } : {}),
    ...(loopBreak && breakRef !== undefined ? { loopBreak: { ...loopBreak, ref: breakRef } } : {}),
  }
}

/**
 * The project without the parts `refs`. A net no remaining part is on leaves the netlist, with its
 * island. Wires and labels stay in the schematic: they are drawing, not parts.
 */
export function withoutParts(project: Project, refs: string[]): Project {
  requireParts(project, refs)
  const gone = new Set(refs)
  const kept = <T extends { ref: string }>(items: T[]) => items.filter((item) => !gone.has(item.ref))
  const components = kept(project.netlist.components)
  const used = new Set(components.flatMap((c) => c.pins.map((p) => p.net)))
  const nets = project.netlist.nets.filter((net) => used.has(net))
  return {
    ...project,
    netlist: { components, nets },
    layout: { islands: project.layout.islands.filter((i) => used.has(i.net)), placements: kept(project.layout.placements) },
    schematic: { ...project.schematic, placements: kept(project.schematic.placements) },
    simulation: withTrimmerRefs(project.simulation, (ref) => (gone.has(ref) ? undefined : ref)),
  }
}

/** A reference is letters followed by anything without spaces, e.g. "D1", "RV2" or "Q10a". */
const REFERENCE = /^[A-Za-z]+\S*$/

/** The project with part `ref` called `newRef` everywhere. */
export function withRenamedPart(project: Project, ref: string, newRef: string): Project {
  requireParts(project, [ref])
  const name = newRef.trim()
  if (!REFERENCE.test(name)) throw new Error(`"${newRef}" is no reference: start with letters, e.g. "D1", and use no spaces`)
  if (name === ref) return project
  if (project.netlist.components.some((c) => c.ref === name)) throw new Error(`There already is a component "${name}"`)
  const renamed = <T extends { ref: string }>(items: T[]) => items.map((item) => (item.ref === ref ? { ...item, ref: name } : item))
  // The netlist, and with it the schematic's placements, stay in reference order.
  const inOrder = <T extends { ref: string }>(items: T[]) => renamed(items).sort((a, b) => naturalCompare(a.ref, b.ref))
  return {
    ...project,
    netlist: { ...project.netlist, components: inOrder(project.netlist.components) },
    layout: { ...project.layout, placements: renamed(project.layout.placements) },
    schematic: { ...project.schematic, placements: inOrder(project.schematic.placements) },
    simulation: withTrimmerRefs(project.simulation, (r) => (r === ref ? name : r)),
  }
}
