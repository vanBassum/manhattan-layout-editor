import { describe, expect, it } from 'vitest'
import { autoScale, withCoupling, newChannel, nextNet, parseVolts, sharedScale, startChannels, toDivisions, type Channel } from './scope'

const time = Array.from({ length: 101 }, (_, k) => k * 1e-6)
const sine = (amplitude: number, dc = 0) => time.map((t) => dc + amplitude * Math.sin(2 * Math.PI * 1e4 * t))

describe('autoScale', () => {
  it('fits a wave in six divisions with the finest 1-2-5 step', () => {
    // 2.2 V peak to peak: 0.5 V/div gives 4.4 divisions, 0.2 V/div 11.
    expect(autoScale(time, sine(1.1), 'dc')).toEqual({ voltsPerDiv: 0.5, offset: 0 })
    expect(autoScale(time, sine(0.1), 'dc')).toEqual({ voltsPerDiv: 0.05, offset: 0 })
  })

  it('centres a wave on a DC level to half a division', () => {
    expect(autoScale(time, sine(0.1, 5), 'dc')).toEqual({ voltsPerDiv: 0.05, offset: 5 })
  })

  it('takes the average off with AC coupling', () => {
    expect(autoScale(time, sine(0.1, 5), 'ac')).toEqual({ voltsPerDiv: 0.05, offset: 0 })
  })
})

describe('channels', () => {
  const waves = new Map([['VIN', sine(0.1)], ['VOUT', sine(1.1)], ['GND1', sine(0)]])
  const nets = [...waves.keys()]

  it('starts with the source and an output, in colours 1 and 2', () => {
    const channels = startChannels(nets, ['VIN', 'VOUT'], time, waves)
    expect(channels.map((c) => [c.slot, c.net, c.voltsPerDiv])).toEqual([[1, 'VIN', 0.05], [2, 'VOUT', 0.5]])
  })

  it('gives a new channel a free colour and a net not shown yet, and stops at three', () => {
    const channels = startChannels(nets, ['VIN', 'VOUT'], time, waves)
    channels.splice(0, 1)
    const added = newChannel(channels, nextNet(nets, channels), time, waves.get(nextNet(nets, channels)))!
    expect([added.slot, added.net]).toEqual([1, 'VIN'])
    const third = newChannel([...channels, added], 'GND1', time, waves.get('GND1'))!
    expect(third.slot).toBe(3)
    expect(newChannel([...channels, added, third], 'VIN', time, waves.get('VIN'))).toBeUndefined()
  })

  it('draws a wave in divisions from the centre', () => {
    const channel: Channel = { slot: 1, net: 'VOUT', voltsPerDiv: 0.5, offset: 1, coupling: 'dc', visible: true }
    expect(toDivisions(channel, [1, 2, 0], 0)).toEqual([0, 2, -2])
  })

  it('labels the grid in volts only when every channel shares its scale', () => {
    const a: Channel = { slot: 1, net: 'A', voltsPerDiv: 0.5, offset: 0, coupling: 'dc', visible: true }
    expect(sharedScale([a, { ...a, slot: 2 }])).toEqual({ voltsPerDiv: 0.5, offset: 0 })
    expect(sharedScale([a, { ...a, slot: 2, voltsPerDiv: 1 }])).toBeUndefined()
    expect(sharedScale([{ ...a, coupling: 'ac' }])).toBeUndefined()
  })
})

describe('withCoupling', () => {
  it('keeps the wave in place when the average comes off or back on', () => {
    const channel: Channel = { slot: 1, net: 'A', voltsPerDiv: 0.05, offset: 5, coupling: 'dc', visible: true }
    const ac = withCoupling(channel, 'ac', time, sine(0.1, 5))
    expect(ac.coupling).toBe('ac')
    expect(ac.offset).toBeCloseTo(0, 6)
    expect(withCoupling(ac, 'dc', time, sine(0.1, 5)).offset).toBeCloseTo(5, 6)
  })
})

describe('parseVolts', () => {
  it('reads signs, prefixes and an optional unit', () => {
    expect(parseVolts('-1.5')).toBe(-1.5)
    expect(parseVolts('200m')).toBeCloseTo(0.2)
    expect(parseVolts('-50 mV')).toBeCloseTo(-0.05)
    expect(parseVolts('3 V')).toBe(3)
    expect(parseVolts('abc')).toBeUndefined()
  })
})
