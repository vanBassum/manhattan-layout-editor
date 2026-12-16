import { test } from 'vitest'
import { audioNetlist, audioSimulation, definitions } from './audio'
import { spiceCircuit } from '../simulation/spiceNetlist'
import { runInEngine } from '../simulation/spiceEngine'

test('step', async () => {
  const circuit = spiceCircuit(audioNetlist, definitions, audioSimulation)
  const vin = circuit.sources.find((s) => s.net === 'VIN')!.element
  const a = 0.5 / 11, T = 103e-6, e = 1e-7, dt = 1e-7
  for (const spec of [`DC 0 PULSE(${-a} ${a} ${T / 2} ${e} ${e} ${T / 2 - e} ${T})`, `PULSE(${-a} ${a} ${T / 2} ${e} ${e} ${T / 2 - e} ${T})`]) {
    const lines = circuit.lines.map((l) => (l.startsWith(vin + ' ') ? `${vin} vin 0 ${spec}` : l))
    const r = await runInEngine([...lines, '.options interp', `.tran ${dt} ${1.5 * T} 0 ${dt}`, '.end'].join('\n'))
    const t = r.vectors.find((v) => v.name === 'time')!.values as number[]
    const vi = r.vectors.find((v) => v.name === 'v(vin)')!.values as number[]
    const vo = r.vectors.find((v) => v.name === 'v(spk)')!.values as number[]
    const at = (x: number) => { const k = t.findIndex((y) => y >= x); return `${x * 1e6}us in=${vi[k]?.toFixed(4)} out=${vo[k]?.toFixed(4)}` }
    console.log(spec.slice(0, 12), [0, 1e-6, 10e-6, 40e-6, 60e-6, 100e-6, 140e-6].map(at).join(' | '))
  }
}, 60000)
