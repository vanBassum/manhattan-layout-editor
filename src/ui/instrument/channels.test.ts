import { describe, expect, it } from 'vitest'
import { analysisKind, fitted } from './analyses'
import { autoScale, couplingShift, newChannel, nextSource, parseQuantity, sharedScale, toDivisions, withCoupling, type Channel, type ChannelSource } from './channels'

const time = Array.from({ length: 101 }, (_, k) => k * 1e-6)
const sine = (amplitude: number, dc = 0) => time.map((t) => dc + amplitude * Math.sin(2 * Math.PI * 1e4 * t))
const net = (name: string): ChannelSource => ({ kind: 'net', net: name })
const channel = (overrides: Partial<Channel> = {}): Channel => ({
  slot: 1,
  source: net('A'),
  quantity: 'volts',
  perDiv: 0.5,
  offset: 0,
  coupling: 'dc',
  visible: true,
  ...overrides,
})

describe('autoScale', () => {
  it('fits a wave in six divisions with the finest 1-2-5 step', () => {
    // 2.2 V peak to peak: 0.5 V/div gives 4.4 divisions, 0.2 V/div 11.
    expect(autoScale(sine(1.1), 'volts')).toEqual({ perDiv: 0.5, offset: 0 })
    expect(autoScale(sine(0.1), 'volts')).toEqual({ perDiv: 0.05, offset: 0 })
  })

  it('centres a wave on a DC level to half a division', () => {
    expect(autoScale(sine(0.1, 5), 'volts')).toEqual({ perDiv: 0.05, offset: 5 })
  })

  it('takes the average off with AC coupling', () => {
    const wave = sine(0.1, 5)
    expect(autoScale(wave, 'volts', couplingShift('ac', time, wave))).toEqual({ perDiv: 0.05, offset: 0 })
  })

  it('steps gain in dB and phase in degrees', () => {
    expect(autoScale([-30, 10], 'gain').perDiv).toBe(10)
    expect(autoScale([-180, 0], 'phase').perDiv).toBe(30)
    expect(autoScale([-270, 0], 'phase').perDiv).toBe(45)
  })
})

describe('channels', () => {
  const sources = ['VIN', 'VOUT', 'GND1'].map(net)

  it('starts a transient on the source and the output, in colours 1 and 2', () => {
    const channels = analysisKind('transient').startChannels(sources, { input: 'VIN', output: 'VOUT' })
    expect(channels.map((c) => [c.slot, c.source, c.quantity])).toEqual([[1, net('VIN'), 'volts'], [2, net('VOUT'), 'volts']])
  })

  it('gives a new channel a free colour and a source not shown yet, and stops at three', () => {
    const channels = analysisKind('transient').startChannels(sources, { input: 'VIN', output: 'VOUT' }).slice(1)
    const added = newChannel(channels, nextSource(sources, channels), 'volts')!
    expect([added.slot, added.source]).toEqual([1, net('VIN')])
    const third = newChannel([...channels, added], net('GND1'), 'volts')!
    expect(third.slot).toBe(3)
    expect(newChannel([...channels, added, third], net('VIN'), 'volts')).toBeUndefined()
  })

  it('fits a waiting channel once its signal is there', () => {
    const waiting = newChannel([], net('A'), 'volts')!
    expect(waiting.fit).toBe(true)
    const screen = { x: time, signals: [{ source: net('A'), values: { volts: sine(1.1) } }] }
    const done = fitted(waiting, screen)
    expect(done.fit).toBeUndefined()
    expect(done.perDiv).toBe(0.5)
    expect(fitted(waiting, undefined)).toBe(waiting)
  })

  it('draws a signal in divisions from the centre', () => {
    expect(toDivisions(channel({ offset: 1 }), [1, 2, 0])).toEqual([0, 2, -2])
  })

  it('labels the grid in the quantity only when every channel shares its scale', () => {
    const a = channel()
    expect(sharedScale([a, { ...a, slot: 2 }])).toEqual({ quantity: 'volts', perDiv: 0.5, offset: 0 })
    expect(sharedScale([a, { ...a, slot: 2, perDiv: 1 }])).toBeUndefined()
    expect(sharedScale([a, { ...a, slot: 2, quantity: 'gain' }])).toBeUndefined()
    expect(sharedScale([{ ...a, coupling: 'ac' }])).toBeUndefined()
  })
})

describe('withCoupling', () => {
  it('keeps the wave in place when the average comes off or back on', () => {
    const ac = withCoupling(channel({ perDiv: 0.05, offset: 5 }), 'ac', time, sine(0.1, 5))
    expect(ac.coupling).toBe('ac')
    expect(ac.offset).toBeCloseTo(0, 6)
    expect(withCoupling(ac, 'dc', time, sine(0.1, 5)).offset).toBeCloseTo(5, 6)
  })
})

describe('parseQuantity', () => {
  it('reads signs, prefixes and an optional unit', () => {
    expect(parseQuantity('-1.5', 'V')).toBe(-1.5)
    expect(parseQuantity('200m', 'V')).toBeCloseTo(0.2)
    expect(parseQuantity('-50 mV', 'V')).toBeCloseTo(-0.05)
    expect(parseQuantity('20 µs', 's')).toBeCloseTo(20e-6)
    expect(parseQuantity('-3 dB', 'dB')).toBe(-3)
    expect(parseQuantity('abc', 'V')).toBeUndefined()
  })
})
