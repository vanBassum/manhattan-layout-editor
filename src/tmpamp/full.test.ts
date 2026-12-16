import { test } from 'vitest'
import { audioNetlist, audioSimulation, definitions } from './audio'
import { spiceCircuit } from '../simulation/spiceNetlist'
import { runInEngine } from '../simulation/spiceEngine'
import { runAmplifierTest } from '../simulation/amplifierTest'
import { writeFileSync } from 'fs'

test('full', async () => {
  const circuit = spiceCircuit(audioNetlist, definitions, audioSimulation)
  for (const profile of ['audio', 'broadband'] as const) {
    const t0 = performance.now()
    let last = t0
    const report = await runAmplifierTest(circuit, { profile, output: 'SPK', load: 'RL1', watts: 1, hertz: 1000, ohms: 50 }, runInEngine, (label, done, total) => {
      const now = performance.now(); console.log(`${done}/${total} ${label} +${Math.round(now - last)}ms`); last = now
    })
    console.log(profile, 'total', Math.round(performance.now() - t0), 'problems', JSON.stringify(report.problems))
    const slim = JSON.stringify(report, (k, v) => (Array.isArray(v) && v.length > 20 ? `[${v.length}]` : v instanceof Map ? Object.fromEntries(v) : v), 1)
    writeFileSync(`./scratchpad/report-${profile}.json`, slim)
  }
}, 600000)
