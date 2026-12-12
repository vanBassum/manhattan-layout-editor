import { describe, expect, it } from 'vitest'
import example from '../examples/Sziklai emittor follower.json?raw'
import { projectFromFile } from '../documents/projectFormat'
import { withoutParts, withRenamedPart } from './parts'
import type { Project } from './types'

/** The example, with a wiper position kept for R2 and the loop broken there, so the simulation's refs can be checked too. */
function exampleProject(): Project {
  const project = projectFromFile(example)
  return { ...project, simulation: { sources: [], models: {}, trimmers: { R2: 0.5, R5: 0.25 }, loopBreak: { ref: 'R2', pin: '1' } } }
}

const refsOf = (project: Project) => ({
  netlist: project.netlist.components.map((c) => c.ref),
  pcb: project.layout.placements.map((p) => p.ref).sort(),
  schematic: project.schematic.placements.map((p) => p.ref),
  trimmers: Object.keys(project.simulation?.trimmers ?? {}),
})

describe('withoutParts', () => {
  it('takes the parts out of the netlist, both placements and the trimmer positions', () => {
    const removed = withoutParts(exampleProject(), ['R2', 'Q2'])
    const refs = refsOf(removed)
    for (const list of Object.values(refs)) {
      expect(list).not.toContain('R2')
      expect(list).not.toContain('Q2')
    }
    expect(refs.trimmers).toEqual(['R5'])
    expect(removed.simulation?.loopBreak).toBeUndefined()
    expect(refs.netlist).toHaveLength(10)
  })

  it('drops a net, and its island, once no part is on it any more', () => {
    // Q2_C is on Q2 and R7 only; Q2_E on Q2 and R6.
    const project = exampleProject()
    const removed = withoutParts(project, ['Q2', 'R7'])
    expect(removed.netlist.nets).not.toContain('Q2_C')
    expect(removed.netlist.nets).toContain('Q2_E')
    expect(removed.layout.islands.map((i) => i.net)).not.toContain('Q2_C')
    expect(removed.schematic.wires).toEqual(project.schematic.wires)
  })

  it('refuses a part that does not exist, changing nothing', () => {
    expect(() => withoutParts(exampleProject(), ['R1', 'X9'])).toThrow('"X9"')
  })
})

describe('withRenamedPart', () => {
  it('renames the part everywhere and keeps the netlist in reference order', () => {
    const project = exampleProject()
    const renamed = withRenamedPart(project, 'R2', 'R9')
    const refs = refsOf(renamed)
    expect(refs.netlist).toEqual(['C1', 'C2', 'C3', 'Q1', 'Q2', 'R1', 'R3', 'R4', 'R5', 'R6', 'R7', 'R9'])
    expect(refs.schematic).toEqual(refs.netlist)
    expect(refs.pcb).toContain('R9')
    expect(renamed.simulation?.trimmers).toEqual({ R9: 0.5, R5: 0.25 })
    expect(renamed.simulation?.loopBreak).toEqual({ ref: 'R9', pin: '1' })
    const before = project.netlist.components.find((c) => c.ref === 'R2')!
    expect(renamed.netlist.components.find((c) => c.ref === 'R9')).toEqual({ ...before, ref: 'R9' })
    const placement = project.schematic.placements.find((p) => p.ref === 'R2')!
    expect(renamed.schematic.placements.find((p) => p.ref === 'R9')).toEqual({ ...placement, ref: 'R9' })
  })

  it('refuses a reference that is taken or not a reference', () => {
    expect(() => withRenamedPart(exampleProject(), 'R2', 'R1')).toThrow('already')
    expect(() => withRenamedPart(exampleProject(), 'R2', '12')).toThrow('no reference')
    expect(() => withRenamedPart(exampleProject(), 'R2', 'R 9')).toThrow('no reference')
  })
})
