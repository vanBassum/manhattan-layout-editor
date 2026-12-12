import { describe, expect, it } from 'vitest'
import { referencesFor, runsOf, withOpenTabsOnly, withRun, type RunStore } from './simulationRuns'

type Analysis = 'transient' | 'bode plot'
type Run = { name: string; failed?: boolean }
const comparable = (run: Run) => !run.failed
const tabs = [
  { id: 'a', name: 'Amp' },
  { id: 'b', name: 'Amp (copy)' },
  { id: 'c', name: 'Other' },
]

describe('withRun', () => {
  it('keeps each project its own runs', () => {
    let store: RunStore<Analysis, Run> = {}
    store = withRun(store, 'a', 'transient', { name: 'a1' }, comparable)
    store = withRun(store, 'b', 'transient', { name: 'b1' }, comparable)
    expect(runsOf(store, 'a').latest.transient).toEqual({ name: 'a1' })
    expect(runsOf(store, 'b').latest.transient).toEqual({ name: 'b1' })
    expect(runsOf(store, 'c').latest).toEqual({})
  })

  it('keeps the run it replaces as the previous one, unless that one failed', () => {
    let store: RunStore<Analysis, Run> = {}
    store = withRun(store, 'a', 'transient', { name: 'first' }, comparable)
    store = withRun(store, 'a', 'transient', { name: 'second' }, comparable)
    expect(runsOf(store, 'a').previous.transient).toEqual({ name: 'first' })
    store = withRun(store, 'a', 'transient', { name: 'broken', failed: true }, comparable)
    store = withRun(store, 'a', 'transient', { name: 'third' }, comparable)
    expect(runsOf(store, 'a').previous.transient).toEqual({ name: 'second' })
  })
})

describe('withOpenTabsOnly', () => {
  it('drops the runs of closed tabs, and returns the same store when none closed', () => {
    let store: RunStore<Analysis, Run> = {}
    store = withRun(store, 'a', 'transient', { name: 'a1' }, comparable)
    store = withRun(store, 'b', 'transient', { name: 'b1' }, comparable)
    expect(withOpenTabsOnly(store, ['a', 'b'])).toBe(store)
    expect(Object.keys(withOpenTabsOnly(store, ['b']))).toEqual(['b'])
  })
})

describe('referencesFor', () => {
  it('offers the previous run, then the other tabs with a run of that analysis, in tab order', () => {
    let store: RunStore<Analysis, Run> = {}
    store = withRun(store, 'c', 'bode plot', { name: 'c1' }, comparable)
    store = withRun(store, 'a', 'bode plot', { name: 'a1' }, comparable)
    store = withRun(store, 'a', 'bode plot', { name: 'a2' }, comparable)
    store = withRun(store, 'b', 'transient', { name: 'b-transient' }, comparable)
    expect(referencesFor(store, 'a', 'bode plot', tabs, comparable)).toEqual([
      { key: 'previous', label: 'Previous run', run: { name: 'a1' } },
      { key: 'tab:c', label: 'Other', run: { name: 'c1' } },
    ])
  })

  it('leaves out failed runs', () => {
    let store: RunStore<Analysis, Run> = {}
    store = withRun(store, 'b', 'bode plot', { name: 'b1', failed: true }, comparable)
    expect(referencesFor(store, 'a', 'bode plot', tabs, comparable)).toEqual([])
  })
})
