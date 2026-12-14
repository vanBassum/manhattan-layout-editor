import { describe, expect, it } from 'vitest'
import sziklai from '../examples/Sziklai emittor follower.json?raw'
import { projectFromFile } from '../documents/projectFormat'
import type { Netlist, Simulation, Source } from '../model/types'
import { runInEngine } from './spiceEngine'
import {
  bodeNetlist,
  loopGainNetlist,
  operatingPointNetlist,
  partValue,
  readFrequencyResponse,
  readLoopGain,
  readOperatingPoint,
  readTransient,
  spiceCircuit,
  transientNetlist,
  unwrapDegrees,
} from './spiceNetlist'

describe('partValue', () => {
  it.each([
    ['12k', 12e3],
    ['4k7', 4.7e3],
    ['2.2uF', 2.2e-6],
    ['220uF', 220e-6],
    ['100n', 100e-9],
    ['80Ω', 80],
    ['2R2', 2.2],
    ['1M', 1e6],
    ['10m', 10e-3],
    ['47 pF', 47e-12],
    ['1mA', 1e-3],
    ['250 uA', 250e-6],
  ])('reads %s', (text, expected) => {
    expect(partValue(text)).toBeCloseTo(expected, 15)
  })

  it.each(['', 'BD140', '1.5k7', '4 7', '10 kΩ x'])('refuses %j', (text) => {
    expect(partValue(text)).toBeUndefined()
  })
})

const divider: Netlist = {
  components: [
    { ref: 'R1', value: '1k', footprint: '', pins: [{ number: '1', net: 'VCC' }, { number: '2', net: 'MID' }] },
    { ref: 'R2', value: '3k', footprint: '', pins: [{ number: '1', net: 'MID' }, { number: '2', net: 'GND' }] },
  ],
  nets: ['GND', 'MID', 'VCC'],
}
const fiveVolts: Simulation = { sources: [{ net: 'VCC', shape: 'dc', volts: 5 }], models: {} }

describe('spiceCircuit', () => {
  it('writes parts with ground as node 0 and values as plain numbers', () => {
    const circuit = spiceCircuit(divider, undefined, fiveVolts)
    expect(circuit.lines).toEqual(['* Manhattan schematic', 'R1 vcc mid 1000', 'R2 mid 0 3000', 'V_vcc vcc 0 DC 5'])
  })

  it('lists every problem at once', () => {
    const netlist: Netlist = {
      components: [
        { ref: 'R1', value: 'ten', footprint: '', pins: [{ number: '1', net: 'A' }, { number: '2', net: 'GND' }] },
        { ref: 'Q1', value: 'BC547', footprint: 'TO-92', pins: [{ number: '1', net: 'A' }, { number: '2', net: 'B' }, { number: '3', net: 'GND' }] },
      ],
      nets: ['A', 'B', 'GND'],
    }
    expect(() => spiceCircuit(netlist, undefined, { sources: [], models: {} })).toThrow(
      'R1: cannot read "ten" as a value\nQ1: no SPICE model for "BC547"\nAdd a source: nothing powers the circuit',
    )
  })

  it('refuses a model that defines another name', () => {
    const netlist: Netlist = {
      components: [{ ref: 'D1', value: '1N4148', footprint: '', pins: [{ number: '1', net: 'A' }, { number: '2', net: 'GND' }] }],
      nets: ['A', 'GND'],
    }
    const simulation = { sources: [{ net: 'A', shape: 'dc' as const, volts: 1 }], models: { '1N4148': '.model D1N4148 D(IS=2.5n)' } }
    expect(() => spiceCircuit(netlist, undefined, simulation)).toThrow('D1: the model for "1N4148" does not start with ".model 1N4148"')
  })

  it('splits a trimmer at its wiper position, and asks for one until it is set', () => {
    const netlist: Netlist = {
      components: [
        { ref: 'RV1', value: '1k', footprint: '', pins: [{ number: '1', net: 'VCC' }, { number: '2', net: 'MID' }, { number: '3', net: 'GND' }] },
      ],
      nets: ['GND', 'MID', 'VCC'],
    }
    expect(() => spiceCircuit(netlist, undefined, fiveVolts)).toThrow('RV1: set its wiper position under Trimmers')
    const circuit = spiceCircuit(netlist, undefined, { ...fiveVolts, trimmers: { RV1: 0.25 } })
    expect(circuit.lines.join('\n')).toContain('RV1_1 vcc mid 250\nRV1_2 mid 0 750')
  })

  it('gives a net whose name ngspice would change a node of its own', () => {
    const netlist: Netlist = {
      components: [{ ref: 'R1', value: '1k', footprint: '', pins: [{ number: '1', net: 'Net-(R1-Pad1)' }, { number: '2', net: 'GND' }] }],
      nets: ['GND', 'Net-(R1-Pad1)'],
    }
    const circuit = spiceCircuit(netlist, undefined, { sources: [{ net: 'Net-(R1-Pad1)', shape: 'dc', volts: 1 }], models: {} })
    expect(circuit.nodes.get('Net-(R1-Pad1)')).toBe('n1')
  })
})

describe('operating point in ngspice', () => {
  it('drives a current source out of its second pin', async () => {
    const netlist: Netlist = {
      components: [
        { ref: 'I1', value: '1mA', footprint: '', pins: [{ number: '1', net: 'GND' }, { number: '2', net: 'TOP' }] },
        { ref: 'R1', value: '2k', footprint: '', pins: [{ number: '1', net: 'TOP' }, { number: '2', net: 'GND' }] },
        { ref: 'R2', value: '1k', footprint: '', pins: [{ number: '1', net: 'VCC' }, { number: '2', net: 'GND' }] },
      ],
      nets: ['GND', 'TOP', 'VCC'],
    }
    const circuit = spiceCircuit(netlist, undefined, fiveVolts)
    expect(circuit.lines).toContain('I1 0 top DC 0.001')
    const point = readOperatingPoint(circuit, (await runInEngine(operatingPointNetlist(circuit))).vectors)
    expect(point.volts.get('TOP')).toBeCloseTo(2, 6)
  })

  it('solves a divider', async () => {
    const circuit = spiceCircuit(divider, undefined, fiveVolts)
    const point = readOperatingPoint(circuit, (await runInEngine(operatingPointNetlist(circuit))).vectors)
    expect(point.volts.get('MID')).toBeCloseTo(3.75, 6)
    expect(point.volts.get('GND')).toBe(0)
    expect(point.dcSources).toEqual([{ net: 'VCC', volts: 5, amps: expect.closeTo(1.25e-3, 9) }])
  })

  it('biases the Sziklai example with both transistors on', async () => {
    const project = projectFromFile(sziklai)
    const circuit = spiceCircuit(project.netlist, project.definitions, project.simulation!)
    const point = readOperatingPoint(circuit, (await runInEngine(operatingPointNetlist(circuit))).vectors)
    expect(point.volts.get('VOUT')).toBeGreaterThan(4)
    expect(point.volts.get('VOUT')).toBeLessThan(7)
    const q2 = point.transistors.find((t) => t.ref === 'Q2')!
    expect(q2.vbe).toBeGreaterThan(0.5)
    expect(q2.ic).toBeGreaterThan(0)
    // The PNP's currents come out of its collector and base.
    expect(point.transistors.find((t) => t.ref === 'Q1')!.ic).toBeLessThan(0)
  })

  it('reports what ngspice could not parse', async () => {
    await expect(runInEngine('* bad\nV1 a 0 DC 5\nQ1 a a 0 NOPE\n.op\n.end')).rejects.toThrow(/can't find model 'nope'/)
  })
})

describe('wave sources', () => {
  const sziklaiWith = (wave: Source) => {
    const project = projectFromFile(sziklai)
    return spiceCircuit(project.netlist, project.definitions, { ...project.simulation!, sources: [{ net: 'VCC', shape: 'dc', volts: 12 }, wave] })
  }

  it('holds its net at 0 V for the operating point, so an input behind a capacitor no longer floats', async () => {
    const circuit = sziklaiWith({ net: 'VIN', shape: 'square', volts: 0.5, hertz: 1e6, edgeSeconds: 1e-8 })
    const run = await runInEngine(operatingPointNetlist(circuit))
    expect(readOperatingPoint(circuit, run.vectors).volts.get('VIN')).toBeCloseTo(0, 9)
    expect(run.warnings).toEqual([])
  })

  it('refuses a net another source already drives', () => {
    expect(() => sziklaiWith({ net: 'VCC', shape: 'sine', volts: 1, hertz: 1e3 })).toThrow('Source on VCC: another source already drives that net')
  })

  it('refuses square edges that would take up half the period', () => {
    expect(() => sziklaiWith({ net: 'VIN', shape: 'square', volts: 1, hertz: 1e6, edgeSeconds: 0.5e-6 })).toThrow(
      'Source on VIN: its rise/fall time must be shorter than half its period',
    )
  })

  it('shows a square wave through the follower for five periods', async () => {
    const circuit = sziklaiWith({ net: 'VIN', shape: 'square', volts: 0.5, hertz: 1e6, edgeSeconds: 1e-8 })
    const trace = readTransient(circuit, (await runInEngine(transientNetlist(circuit))).vectors)
    expect(trace.time.at(-1)).toBeCloseTo(5e-6, 12)
    const at = (net: string, seconds: number) => trace.volts.get(net)![trace.time.findIndex((t) => t >= seconds)]
    // Late in the first high half the edge has settled: the output follows the input with a gain near 1.
    expect(at('VIN', 0.4e-6)).toBeCloseTo(0.5, 6)
    expect(at('VOUT', 0.4e-6) - at('VOUT', 0)).toBeCloseTo(0.5, 1)
    expect(at('VIN', 0.9e-6)).toBeCloseTo(-0.5, 6)
  })
})

describe('Bode plot', () => {
  // A first-order low-pass: its corner is at 1 / (2π · 1 kΩ · 1 µF) ≈ 159 Hz.
  const lowPass: Netlist = {
    components: [
      { ref: 'R1', value: '1k', footprint: '', pins: [{ number: '1', net: 'VIN' }, { number: '2', net: 'VOUT' }] },
      { ref: 'C1', value: '1u', footprint: '', pins: [{ number: '1', net: 'VOUT' }, { number: '2', net: 'GND' }] },
    ],
    nets: ['GND', 'VIN', 'VOUT'],
  }
  const driven: Simulation = { sources: [{ net: 'VIN', shape: 'sine', volts: 1, hertz: 1e3 }], models: {} }

  it('drives the wave source with 1 V AC and nothing else', () => {
    const circuit = spiceCircuit(lowPass, undefined, { ...driven, sources: [{ net: 'VOUT', shape: 'dc', volts: 0 }, ...driven.sources] })
    expect(() => spiceCircuit(lowPass, undefined, { sources: [{ net: 'VIN', shape: 'dc', volts: 1 }], models: {} })).not.toThrow()
    const netlist = bodeNetlist(circuit, { startHertz: 10, stopHertz: 1e5 })
    expect(netlist).toContain('V_vin vin 0 DC 0 AC 1\n')
    expect(netlist).toContain('V_vout vout 0 DC 0\n')
    expect(netlist).toContain('.ac dec 20 10 100000\n')
  })

  it('needs a wave source to drive the circuit', () => {
    const circuit = spiceCircuit(lowPass, undefined, { sources: [{ net: 'VIN', shape: 'dc', volts: 1 }], models: {} })
    expect(() => bodeNetlist(circuit, { startHertz: 10, stopHertz: 1e5 })).toThrow(/Bode plot/)
  })

  it('finds a low-pass 3 dB and 45° down at its corner', async () => {
    const circuit = spiceCircuit(lowPass, undefined, driven)
    const corner = 1 / (2 * Math.PI * 1e3 * 1e-6)
    const response = readFrequencyResponse(circuit, (await runInEngine(bodeNetlist(circuit, { startHertz: corner, stopHertz: corner * 1e3 }))).vectors)
    expect(response.hertz[0]).toBeCloseTo(corner, 6)
    expect(response.inputNet).toBe('VIN')
    const out = response.nets.get('VOUT')!
    expect(out.decibels[0]).toBeCloseTo(-3.01, 2)
    expect(out.degrees[0]).toBeCloseTo(-45, 3)
    // A decade per 20 dB on the way down.
    expect(out.decibels.at(-1)).toBeCloseTo(-60, 0)
    expect(response.nets.get('VIN')!.decibels.every((db) => Math.abs(db) < 1e-9)).toBe(true)
  })
})

describe('Bode plot of the Sziklai example', () => {
  it('follows the input at 0 dB mid-band and rolls off below, behind its input capacitor', async () => {
    const project = projectFromFile(sziklai)
    const circuit = spiceCircuit(project.netlist, project.definitions, {
      ...project.simulation!,
      sources: [{ net: 'VCC', shape: 'dc', volts: 12 }, { net: 'VIN', shape: 'sine', volts: 0.5, hertz: 1e3 }],
    })
    const run = await runInEngine(bodeNetlist(circuit, { startHertz: 0.1, stopHertz: 1e5 }))
    const response = readFrequencyResponse(circuit, run.vectors)
    const at = (hertz: number) => response.nets.get('VOUT')!.decibels[response.hertz.findIndex((f) => f >= hertz)]
    expect(at(1e3)).toBeGreaterThan(-1)
    expect(at(1e3)).toBeLessThan(0.1)
    expect(at(0.1)).toBeLessThan(at(1e3) - 3)
  })
})

describe('loop gain', () => {
  const broken: Simulation = { ...fiveVolts, loopBreak: { ref: 'R2', pin: '1' } }

  it('moves the broken pin onto a node of its own behind a 0 V source, which leaves the operating point as it was', async () => {
    const circuit = spiceCircuit(divider, undefined, broken)
    expect(circuit.lines).toContain('R2 loop_break 0 3000')
    expect(circuit.lines).toContain('V_LOOP loop_break mid DC 0')
    const point = readOperatingPoint(circuit, (await runInEngine(operatingPointNetlist(circuit))).vectors)
    expect(point.volts.get('MID')).toBeCloseTo(3.75, 6)
  })

  it('reads what comes back around the loop: through a divider, R1 / R2 at every frequency', async () => {
    const circuit = spiceCircuit(divider, undefined, broken)
    const loop = readLoopGain(circuit, (await runInEngine(loopGainNetlist(circuit, { startHertz: 10, stopHertz: 1e3 }))).vectors)
    expect(loop.at).toEqual({ ref: 'R2', pin: '1' })
    expect(loop.decibels.every((db) => Math.abs(db - 20 * Math.log10(1 / 3)) < 1e-6)).toBe(true)
    expect(loop.degrees.every((deg) => Math.abs(deg) < 1e-6)).toBe(true)
  })

  it('refuses a pin that is not there or on ground', () => {
    expect(() => spiceCircuit(divider, undefined, { ...fiveVolts, loopBreak: { ref: 'R2', pin: '7' } })).toThrow('Loop break at R2 pin 7: there is no such pin')
    expect(() => spiceCircuit(divider, undefined, { ...fiveVolts, loopBreak: { ref: 'R2', pin: '2' } })).toThrow('Loop break at R2 pin 2: that pin is on ground')
  })
})

describe('unwrapDegrees', () => {
  it('carries a phase on past -180° instead of jumping to +180°, and back', () => {
    expect(unwrapDegrees([-170, -179, 179, 170, -175])).toEqual([-170, -179, -181, -190, -175])
  })
})
