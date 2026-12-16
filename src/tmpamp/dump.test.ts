import { it } from 'vitest'
import { netlist, definitions, models } from './base'
import { spiceCircuit } from '../simulation/spiceNetlist'
it('dump', () => {
  const circuit = spiceCircuit(netlist, definitions, { sources: [{ net: 'V+', shape: 'dc', volts: 12 }, { net: 'V-', shape: 'dc', volts: -12 }, { net: 'VIN', shape: 'sine', volts: 0.5, hertz: 1000 } as never], models, trimmers: { RV1: 0.8 } })
  console.log(circuit.lines.filter((l) => !l.startsWith('.model') && !l.startsWith('+')).join('\n'))
  console.log([...circuit.nodes].join(' '))
})
