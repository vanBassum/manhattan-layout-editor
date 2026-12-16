
import { spiceCircuit, transientNetlist, readTransient } from '../simulation/spiceNetlist'
import { runInEngine } from '../simulation/spiceEngine'
import type { Netlist, Simulation } from '../model/types'

export const TO92 = 'TO-92-3_L4.9-W3.7-P2.54-L'
const TO126 = 'TO-126-3_L7.6-W2.7-P2.30-L'
const p = (...nets: string[]) => nets.map((net, k) => ({ number: String(k + 1), net }))
export const c = (ref: string, value: string, footprint: string, ...nets: string[]) => ({ ref, value, footprint, pins: p(...nets) })
export const netlist: Netlist = {
  components: [
    c('C1', '2.2uF', 'CAP-TH_L7.2-W3.5-P5.00', 'VIN', 'C1.2'),
    c('C2', '22uF', 'CAP-TH_BD5.0-P2.00', 'C2.1', 'GND'),
    c('C3', '47pF', 'CAP-TH_L5.5-W2.5-P5.00', 'C3.1', 'C3.2'),
    c('C4', '100nF', 'CAP-TH_L5.5-W2.5-P5.00', 'V+', 'GND'),
    c('C5', '220uF', 'CAP-TH_BD10.0-P5.00', 'V+', 'GND'),
    c('C6', '100nF', 'CAP-TH_L5.5-W2.5-P5.00', 'V-', 'GND'),
    c('C7', '220uF', 'CAP-TH_BD10.0-P5.00', 'GND', 'V-'),
    { ...c('D1', 'LM385B-2.5', TO92, '', 'Q5.2', 'V-'), definition: 'lm385' },
    c('Q1', 'BC556', TO92, 'C3.1', 'Q1.2', 'V+'),
    c('Q2', 'BC556', TO92, 'Q1.2', 'Q1.2', 'V+'),
    c('Q3', 'BC546', TO92, 'C3.1', 'C1.2', 'Q3.3'),
    c('Q4', 'BC546', TO92, 'Q1.2', 'Q4.2', 'Q3.3'),
    c('Q5', 'BC546', TO92, 'Q3.3', 'Q5.2', 'Q5.3'),
    c('Q6', 'BC556', TO92, 'C3.2', 'C3.1', 'V+'),
    c('Q7', 'BC546', TO92, 'Q7.1', 'Q5.2', 'Q7.3'),
    c('Q8', 'BD140', TO126, 'V+', 'Q8.2', 'Q8.3'),
    c('Q9', 'BC546', TO92, 'Q9.1', 'Q9.2', 'Q9.3'),
    c('Q10', 'BC546', TO92, 'C3.2', 'Q10.2', 'Q7.1'),
    c('Q11', 'BC556', TO92, 'Q11.1', 'Q11.2', 'Q11.3'),
    c('Q12', 'BD139', TO126, 'V-', 'Q12.2', 'Q12.3'),
    c('R1', '43k', 'R_AXIAL-0.4', 'C1.2', 'GND'),
    c('R2', '10k', 'R_AXIAL-0.4', 'GND', 'Q5.2'),
    c('R3', '2k', 'R_AXIAL-0.4', 'Q5.3', 'V-'),
    c('R4', '120k', 'R_AXIAL-0.4', 'VOUT', 'Q4.2'),
    c('R5', '12k', 'R_AXIAL-0.4', 'Q4.2', 'C2.1'),
    c('R6', '2k', 'R_AXIAL-0.4', 'Q7.3', 'V-'),
    c('R7', '10k', 'R_AXIAL-0.4', 'C3.2', 'Q10.2'),
    c('R8', '82Ω', 'R_AXIAL-0.4', 'C3.2', 'Q9.2'),
    c('R9', '270Ω', 'R_AXIAL-0.4', 'V+', 'Q8.3'),
    c('R10', '10Ω', 'R_AXIAL-0.4', 'Q8.3', 'Q9.1'),
    c('R11', '27Ω', 'R_AXIAL-0.4', 'Q9.3', 'Q8.2'),
    c('R12', '0.5Ω', 'R_AXIAL-0.8', 'Q8.2', 'VOUT'),
    c('R13', '0.5Ω', 'R_AXIAL-0.8', 'VOUT', 'Q12.2'),
    c('R14', '27Ω', 'R_AXIAL-0.4', 'Q11.3', 'Q12.2'),
    c('R15', '10Ω', 'R_AXIAL-0.4', 'Q11.1', 'Q12.3'),
    c('R16', '270Ω', 'R_AXIAL-0.4', 'Q12.3', 'V-'),
    c('R17', '82Ω', 'R_AXIAL-0.4', 'Q7.1', 'Q11.2'),
    c('RL1', '8Ω', 'R_AXIAL-0.4', 'VOUT', 'GND'),
    c('RV1', '10k', 'RES-ADJ-TH_3296W', 'Q10.2', 'Q7.1', 'Q7.1'),
  ],
  nets: [],
}
netlist.nets = [...new Set(netlist.components.flatMap((x) => x.pins.map((q) => q.net)).filter(Boolean))]

export const definitions = {
  lm385: {
    name: 'LM385', pins: [{ number: '1', name: 'NC' }, { number: '2', name: 'K' }, { number: '3', name: 'A' }],
    symbol: { pins: [{ number: '1', x: -5.08, y: 0, dx: -1, dy: 0 }, { number: '2', x: 0, y: -5.08, dx: 0, dy: -1 }, { number: '3', x: 0, y: 5.08, dx: 0, dy: 1 }], graphics: [], label: { x: 0, y: 0 } },
    footprints: { [TO92]: { shape: 'to92', body: { x: -2.45, y: -2.22, w: 4.9, h: 3.7 }, pins: [{ number: '1', x: -1.27, y: 0, dx: 0, dy: 1 }, { number: '2', x: 0, y: 0, dx: 0, dy: 1 }, { number: '3', x: 1.27, y: 0, dx: 0, dy: 1 }], leadLength: 2.54, maxLeadLength: 14 } },
  },
} as never

export const models: Record<string, string> = JSON.parse(process.env.MODELS_JSON ?? '{}')


