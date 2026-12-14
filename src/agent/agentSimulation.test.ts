import { describe, expect, it } from 'vitest'
import sziklai from '../examples/Sziklai emittor follower.json?raw'
import { projectFromFile } from '../documents/projectFormat'
import { changedSimulation, describeSimulation } from './agentSimulation'

const project = projectFromFile(sziklai)

describe('set_simulation', () => {
  it('merges models by value and removes one given null, keeping the sources', () => {
    const changed = changedSimulation(project, { models: { BC546: null, BC547: '.model BC547 NPN(BF=300)' } })
    expect(Object.keys(changed.models).sort()).toEqual(['BC547', 'BD140'])
    expect(changed.sources).toEqual(project.simulation!.sources)
  })

  it('sets amplifier targets on the set-up found, merged by key, and keeps the transient', () => {
    const withTransient = { ...project, simulation: { ...project.simulation!, transient: { stopSeconds: 0.01 } } }
    const set = changedSimulation(withTransient, { amplifier: { watts: 0.02, targets: { gain: '10 .. 12', thd: '≤ 0.1' } } })
    expect(set.amplifier).toMatchObject({ output: 'VOUT', load: 'R3', watts: 0.02, targets: { gain: '10 .. 12', thd: '≤ 0.1' } })
    expect(set.transient).toEqual({ stopSeconds: 0.01 })
    const fewer = changedSimulation({ ...project, simulation: set }, { amplifier: { targets: { thd: null, high: '≥ 100k' } } })
    expect(fewer.amplifier!.targets).toEqual({ gain: '10 .. 12', high: '≥ 100k' })
    expect(changedSimulation({ ...project, simulation: set }, { amplifier: null }).amplifier).toBeUndefined()
  })

  it('refuses a source it cannot simulate', () => {
    expect(() => changedSimulation(project, { sources: [{ net: 'VIN', shape: 'square', volts: 1, hertz: 1000 }] })).toThrow(/"sources" must be/)
  })

  it('sets the Bode sweep, refuses one that runs backwards, and goes back to the default given null', () => {
    const swept = changedSimulation(project, { bode: { startHertz: 10, stopHertz: 1e5 } })
    expect(swept.bode).toEqual({ startHertz: 10, stopHertz: 1e5 })
    expect(changedSimulation({ ...project, simulation: swept }, { models: {} }).bode).toEqual(swept.bode)
    expect(changedSimulation({ ...project, simulation: swept }, { bode: null }).bode).toBeUndefined()
    expect(() => changedSimulation(project, { bode: { startHertz: 1e5, stopHertz: 10 } })).toThrow(/"bode" must be/)
  })
})

describe('get_simulation', () => {
  it('says which models the schematic needs and why it cannot run without them', () => {
    const withoutBc546 = { ...project, simulation: changedSimulation(project, { models: { BC546: null } }) }
    const described = describeSimulation(withoutBc546)
    expect(described.needs.models).toEqual([
      { value: 'BD140', refs: ['Q1'], present: true },
      { value: 'BC546', refs: ['Q2'], present: false },
    ])
    expect(described.problems).toEqual(['Q2: no SPICE model for "BC546"'])
  })
})

describe('set_simulation loopBreak', () => {
  it('sets where the loop is broken, and takes it out given null', () => {
    const broken = changedSimulation(project, { loopBreak: { ref: 'R5', pin: '1' } })
    expect(broken.loopBreak).toEqual({ ref: 'R5', pin: '1' })
    expect(changedSimulation({ ...project, simulation: broken }, { loopBreak: null }).loopBreak).toBeUndefined()
    expect(() => changedSimulation(project, { loopBreak: { ref: 'R5' } })).toThrow(/"loopBreak" must be/)
  })
})
