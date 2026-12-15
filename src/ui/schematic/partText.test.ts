import { describe, expect, it } from 'vitest'
import { buildNetlist } from '../../model/definitions'
import { placedParts } from '../../model/schematic'
import type { Netlist, SchematicPlacement, Wire } from '../../model/types'
import { overlaps, partBodyBox, partTextBox, partTextPlaces, wireBox } from './partText'

const netlist: Netlist = {
  components: [{ ref: 'R1', value: '10k', footprint: '', pins: [{ number: '1', net: 'A' }, { number: '2', net: 'B' }] }],
  nets: ['A', 'B'],
}
const built = buildNetlist(netlist, undefined)
const textBoxOf = (placement: SchematicPlacement, wires: Wire[]) => {
  const parts = placedParts([placement], built)
  return partTextBox(partTextPlaces(parts, wires, []).get('R1')!, parts[0].component)
}

describe('partTextPlaces', () => {
  const horizontal: SchematicPlacement = { ref: 'R1', x: 0, y: 0, rotation: 0 }

  it('puts the text of a horizontal resistor above it, clear of its body', () => {
    const parts = placedParts([horizontal], built)
    const box = textBoxOf(horizontal, [])
    expect(box.y + box.h).toBeLessThan(partBodyBox(parts[0].component, horizontal).y)
  })

  it('puts the text of a vertical resistor beside it, never across its body', () => {
    const vertical = { ...horizontal, rotation: 90 }
    const parts = placedParts([vertical], built)
    expect(overlaps(textBoxOf(vertical, []), partBodyBox(parts[0].component, vertical))).toBe(false)
  })

  it('moves the text to another side when a wire runs where it would go', () => {
    const above = textBoxOf(horizontal, [])
    const wire = { x1: -10, y1: above.y + above.h / 2, x2: 10, y2: above.y + above.h / 2 }
    const box = textBoxOf(horizontal, [wire])
    expect(overlaps(box, wireBox(wire))).toBe(false)
  })

  it('keeps text that was moved by hand where it was put', () => {
    const moved = { ...horizontal, x: 5, y: 5, textOffset: { x: 1, y: 2 } }
    expect(partTextPlaces(placedParts([moved], built), [], []).get('R1')).toEqual({ x: 6, y: 7 })
  })
})
