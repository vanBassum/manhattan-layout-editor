import { refPrefix } from '../model/footprintTemplates'
import type { NetComponent } from '../model/types'
import { isCurrentSource, partValue, type OperatingPoint } from './spiceNetlist'

/** One reading of a probed part, e.g. Ic = -0.0604 A. */
export interface ProbeRow {
  name: string
  value: number
  unit: string
}

/**
 * What the operating point says about `component`: a transistor's Vce, Vbe, Ic, Ib and the power it
 * dissipates; for a two-pin part the voltage across it (pin 1 against pin 2), and for a resistor
 * also its current and power. Undefined for a part the operating point says nothing about.
 */
export function probePart(component: NetComponent, point: OperatingPoint): ProbeRow[] | undefined {
  const transistor = point.transistors.find((t) => t.ref === component.ref)
  if (transistor) {
    const { vce, vbe, ic, ib } = transistor
    return [
      { name: 'Vce', value: vce, unit: 'V' },
      { name: 'Vbe', value: vbe, unit: 'V' },
      { name: 'Ic', value: ic, unit: 'A' },
      { name: 'Ib', value: ib, unit: 'A' },
      // Collector and base currents both flow through the transistor towards the emitter.
      { name: 'P', value: vce * ic + vbe * ib, unit: 'W' },
    ]
  }
  if (component.pins.length !== 2) return undefined
  const [a, b] = component.pins.map((p) => point.volts.get(p.net))
  if (a === undefined || b === undefined) return undefined
  const across: ProbeRow = { name: 'V', value: a - b, unit: 'V' }
  if (isCurrentSource(component)) {
    const amps = partValue(component.value)
    // It drives its current from pin 1 to pin 2, so it delivers power when pin 2 is the higher one.
    return amps === undefined ? [across] : [across, { name: 'I', value: amps, unit: 'A' }, { name: 'P', value: (b - a) * amps, unit: 'W' }]
  }
  const ohms = refPrefix(component.ref).startsWith('R') ? partValue(component.value) : undefined
  if (ohms === undefined || ohms === 0) return [across]
  const amps = (a - b) / ohms
  return [across, { name: 'I', value: amps, unit: 'A' }, { name: 'P', value: (a - b) * amps, unit: 'W' }]
}

/**
 * What flows out of `component` into the wiring at each of its pins, in amps, in the order of its
 * pins; undefined for a pin the operating point does not tell. Known are a transistor's terminals, a
 * resistor's ends (by Ohm's law), a capacitor's (nothing flows at DC) and a current source's.
 */
export function pinCurrents(component: NetComponent, point: OperatingPoint): (number | undefined)[] {
  const unknown = component.pins.map(() => undefined)
  const transistor = point.transistors.find((t) => t.ref === component.ref)
  if (transistor) {
    if (!transistor.pins) return unknown
    const { ic, ib, pins } = transistor
    const out: Record<string, number> = { [pins.collector]: -ic, [pins.base]: -ib, [pins.emitter]: ic + ib }
    return component.pins.map((p) => out[p.number])
  }
  if (component.pins.length !== 2) return unknown
  const prefix = refPrefix(component.ref)
  if (prefix === 'C') return [0, 0]
  if (isCurrentSource(component)) {
    const amps = partValue(component.value)
    return amps === undefined ? unknown : [-amps, amps]
  }
  if (!prefix.startsWith('R')) return unknown
  const [a, b] = component.pins.map((p) => point.volts.get(p.net))
  const ohms = partValue(component.value)
  if (a === undefined || b === undefined || ohms === undefined || ohms === 0) return unknown
  const amps = (a - b) / ohms
  return [-amps, amps]
}
