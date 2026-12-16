import type { Netlist, Simulation } from '../model/types'
import { c, definitions as baseDefinitions, TO92 } from './base'
import models from './models.json'

const TO126 = 'TO-126-3_L7.6-W2.7-P2.30-L'
const R = 'R_AXIAL-0.4'
export const audioNetlist: Netlist = {
  components: [
    c('C1', '22uF', 'CAP-TH_L7.2-W3.5-P5.00', 'VIN', 'C1.2'),
    c('C2', '100uF', 'CAP-TH_BD5.0-P2.00', 'C2.1', 'GND'),
    c('C3', '150pF', 'CAP-TH_L5.5-W2.5-P5.00', 'C3.1', 'C3.2'),
    c('C4', '100nF', 'CAP-TH_L5.5-W2.5-P5.00', 'V+', 'GND'),
    c('C5', '220uF', 'CAP-TH_BD10.0-P5.00', 'V+', 'GND'),
    c('C6', '100nF', 'CAP-TH_L5.5-W2.5-P5.00', 'V-', 'GND'),
    c('C7', '220uF', 'CAP-TH_BD10.0-P5.00', 'GND', 'V-'),
    c('C8', '4.7pF', 'CAP-TH_L5.5-W2.5-P5.00', 'VOUT', 'C8.2'),
    c('C9', '100nF', 'CAP-TH_L5.5-W2.5-P5.00', 'C9.1', 'GND'),
    { ...c('D1', 'LM385B-1.2', TO92, '', 'D1.2', 'V-'), definition: 'lm385' },
    c('L1', '4.7uH', R, 'VOUT', 'SPK'),
    c('Q1', 'BC556', TO92, 'C3.1', 'Q1.2', 'V+'),
    c('Q2', 'BC556', TO92, 'Q1.2', 'Q1.2', 'V+'),
    c('Q3', 'BC546', TO92, 'C3.1', 'C1.2', 'Q3.3'),
    c('Q4', 'BC546', TO92, 'Q1.2', 'C8.2', 'Q4.3'),
    c('Q5', 'BC546', TO92, 'Q5.1', 'D1.2', 'Q5.3'),
    c('Q6', 'BC556', TO92, 'C3.2', 'C3.1', 'V+'),
    c('Q7', 'BC546', TO92, 'Q7.1', 'D1.2', 'Q7.3'),
    c('Q8', 'BD140', TO126, 'V+', 'Q8.2', 'Q8.3'),
    c('Q9', 'BC546', TO92, 'Q9.1', 'Q9.2', 'Q9.3'),
    c('Q10', 'BC546', TO92, 'C3.2', 'Q10.2', 'Q7.1'),
    c('Q11', 'BC556', TO92, 'Q11.1', 'Q11.2', 'Q11.3'),
    c('Q12', 'BD139', TO126, 'V-', 'Q12.2', 'Q12.3'),
    c('R1', '22k', R, 'C1.2', 'GND'),
    c('R2', '10k', R, 'GND', 'D1.2'),
    c('R3', '270Ω', R, 'Q5.3', 'V-'),
    c('R4', '22k', R, 'VOUT', 'C8.2'),
    c('R5', '2.2k', R, 'C8.2', 'C2.1'),
    c('R6', '300Ω', R, 'Q7.3', 'V-'),
    c('R7', '10k', R, 'C3.2', 'Q10.2'),
    c('R8', '22Ω', R, 'C3.2', 'Q9.2'),
    c('R9', '47Ω', R, 'V+', 'Q8.3'),
    c('R10', '10Ω', R, 'Q8.3', 'Q9.1'),
    c('R11', '27Ω', R, 'Q9.3', 'Q8.2'),
    c('R12', '0.5Ω', 'R_AXIAL-0.8', 'Q8.2', 'VOUT'),
    c('R13', '0.5Ω', 'R_AXIAL-0.8', 'VOUT', 'Q12.2'),
    c('R14', '27Ω', R, 'Q11.3', 'Q12.2'),
    c('R15', '10Ω', R, 'Q11.1', 'Q12.3'),
    c('R16', '47Ω', R, 'Q12.3', 'V-'),
    c('R17', '22Ω', R, 'Q7.1', 'Q11.2'),
    c('R18', '33Ω', R, 'Q3.3', 'Q5.1'),
    c('R19', '33Ω', R, 'Q4.3', 'Q5.1'),
    c('R20', '10Ω', R, 'VOUT', 'C9.1'),
    c('R21', '4.7Ω', R, 'VOUT', 'SPK'),
    c('RL1', '8Ω', R, 'SPK', 'GND'),
    c('RV1', '10k', 'RES-ADJ-TH_3296W', 'Q10.2', 'Q7.1', 'Q7.1'),
  ],
  nets: [],
}
audioNetlist.nets = [...new Set(audioNetlist.components.flatMap((x) => x.pins.map((q) => q.net)).filter(Boolean))]
export const definitions = baseDefinitions
export const audioSimulation: Simulation = {
  sources: [
    { net: 'V+', shape: 'dc', volts: 12 },
    { net: 'V-', shape: 'dc', volts: -12 },
    { net: 'VIN', shape: 'square', volts: 0.1, hertz: 100000, edgeSeconds: 1e-8 },
  ],
  models,
  trimmers: { RV1: 0.4205 },
  loopBreak: { ref: 'R4', pin: '1' },
}
