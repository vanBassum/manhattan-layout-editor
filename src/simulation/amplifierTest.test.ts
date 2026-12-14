import { describe, expect, it } from 'vitest'
import sziklai from '../examples/Sziklai emittor follower.json?raw'
import { projectFromFile } from '../documents/projectFormat'
import { defaultAmplifierSetup, runAmplifierTest } from './amplifierTest'
import { runInEngine } from './spiceEngine'
import { spiceCircuit } from './spiceNetlist'

describe('amplifier test of the Sziklai example', () => {
  const project = projectFromFile(sziklai)

  it('finds the load: the resistor from the output to ground', () => {
    expect(defaultAmplifierSetup(project.netlist)).toMatchObject({ output: 'VOUT', load: 'R3' })
  })

  it('measures it as a follower', async () => {
    const circuit = spiceCircuit(project.netlist, project.definitions, project.simulation!)
    const setup = { ...defaultAmplifierSetup(project.netlist)!, watts: 0.02 }
    const labels: string[] = []
    const report = await runAmplifierTest(circuit, setup, runInEngine, (label) => labels.push(label))
    expect(labels[0]).toBe('DC operating point')
    expect(labels.at(-1)).toBe('Done')
    // No loop break is set: a follower has no feedback loop, so what needs the loop gain does not run.
    expect(report.measured).not.toContain('loop')
    expect(report.measured).not.toContain('marginsVsCurrent')
    expect(report.measured).not.toContain('capacitiveLoad')
    expect(report.problems).toEqual({})
    expect(report.response!.gain).toBeGreaterThan(0.9)
    expect(report.response!.gain).toBeLessThan(1)
    expect(report.response!.low).toBeLessThan(20)
    expect(report.dc!.watts).toBeGreaterThan(0.5)
    expect(report.distortion!.thd).toBeLessThan(0.01)
    expect(report.outputImpedance!.atTest).toBeLessThan(5)
    expect(report.power!.clip!.peak).toBeGreaterThan(3)
    expect(report.step!.small.overshootPercent).toBeLessThan(5)
    expect(report.distortionVsFrequency!.y).toHaveLength(10)
  }, 60000)
})
