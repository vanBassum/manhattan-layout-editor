import { describe, expect, it } from 'vitest'
import { wireCurrents } from './wireCurrents'

const wire = (x1: number, y1: number, x2: number, y2: number) => ({ x1, y1, x2, y2 })

describe('wireCurrents', () => {
  it('carries what one pin gives to the other along a wire', () => {
    const pieces = wireCurrents([wire(0, 0, 10, 0)], [
      { at: { x: 0, y: 0 }, amps: 0.002 },
      { at: { x: 10, y: 0 }, amps: -0.002 },
    ])
    expect(pieces).toEqual([{ wire: 0, from: { x: 0, y: 0 }, to: { x: 10, y: 0 }, amps: 0.002 }])
  })

  it('splits a wire where another joins it, and settles each piece', () => {
    // A T: 3 mA in at the left, 1 mA out at the right, 2 mA out down the branch.
    const pieces = wireCurrents([wire(0, 0, 10, 0), wire(5, 0, 5, 5)], [
      { at: { x: 0, y: 0 }, amps: 0.003 },
      { at: { x: 10, y: 0 }, amps: -0.001 },
      { at: { x: 5, y: 5 }, amps: -0.002 },
    ])
    expect(pieces.map((p) => [p.wire, p.from.x, p.to.x, p.amps])).toEqual([
      [0, 0, 5, expect.closeTo(0.003, 12)],
      [0, 5, 10, expect.closeTo(0.001, 12)],
      [1, 5, 5, expect.closeTo(0.002, 12)],
    ])
  })

  it('works out a single unknown from all the rest', () => {
    const pieces = wireCurrents([wire(0, 0, 10, 0), wire(10, 0, 20, 0)], [
      { at: { x: 0, y: 0 }, amps: undefined },
      { at: { x: 10, y: 0 }, amps: 0.001 },
      { at: { x: 20, y: 0 }, amps: 0.004 },
    ])
    expect(pieces.map((p) => p.amps)).toEqual([expect.closeTo(-0.005, 12), expect.closeTo(-0.004, 12)])
  })

  it('leaves a piece open with unknowns on both sides, and settles the rest', () => {
    const pieces = wireCurrents([wire(0, 0, 10, 0), wire(10, 0, 20, 0), wire(20, 0, 30, 0)], [
      { at: { x: 0, y: 0 }, amps: undefined },
      { at: { x: 10, y: 0 }, amps: 0.001 },
      { at: { x: 20, y: 0 }, amps: undefined },
      { at: { x: 30, y: 0 }, amps: 0.002 },
    ])
    expect(pieces.map((p) => p.amps)).toEqual([undefined, undefined, expect.closeTo(-0.002, 12)])
  })

  it('joins wiring through labels of one name', () => {
    // Two islands joined by a label each: 1 mA leaves one, enters the other.
    const pieces = wireCurrents(
      [wire(0, 0, 10, 0), wire(50, 0, 60, 0)],
      [
        { at: { x: 0, y: 0 }, amps: 0.001 },
        { at: { x: 60, y: 0 }, amps: -0.001 },
      ],
      [[{ x: 10, y: 0 }, { x: 50, y: 0 }]],
    )
    expect(pieces.map((p) => p.amps)).toEqual([expect.closeTo(0.001, 12), expect.closeTo(0.001, 12)])
  })

  it('settles nothing when what enters does not add up and nothing is unknown', () => {
    const pieces = wireCurrents([wire(0, 0, 10, 0)], [{ at: { x: 0, y: 0 }, amps: 0.001 }])
    expect(pieces[0].amps).toBeUndefined()
  })

  it('settles nothing in a loop', () => {
    const pieces = wireCurrents([wire(0, 0, 10, 0), wire(10, 0, 10, 10), wire(10, 10, 0, 10), wire(0, 10, 0, 0)], [
      { at: { x: 0, y: 0 }, amps: 0.001 },
      { at: { x: 10, y: 10 }, amps: -0.001 },
    ])
    expect(pieces.every((p) => p.amps === undefined)).toBe(true)
  })
})
