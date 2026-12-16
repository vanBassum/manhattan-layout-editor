import { test } from 'vitest'
import { audioNetlist, audioSimulation, definitions } from './audio'
import { spiceCircuit } from '../simulation/spiceNetlist'
import { runInEngine } from '../simulation/spiceEngine'

function harmonics(t: number[], v: number[], hz: number, periods: number) {
  const n = t.length
  const t0 = t[n - 1] - periods / hz
  const idx = t.findIndex((x) => x >= t0 - 1e-12)
  const ys = v.slice(idx, n - 1)
  const N = ys.length
  const mean = ys.reduce((a, b) => a + b, 0) / N
  const harm = (h: number) => { let re = 0, im = 0; for (let s = 0; s < N; s++) { const a = (2 * Math.PI * h * periods * s) / N; re += (ys[s] - mean) * Math.cos(a); im += (ys[s] - mean) * Math.sin(a) } return (2 * Math.hypot(re, im)) / N }
  const h = Array.from({ length: 10 }, (_, k) => harm(k + 1))
  const thd = Math.sqrt(h.slice(1).reduce((a, b) => a + b * b, 0)) / h[0]
  return { h1: h[0], thdPct: thd * 100, dbc: h.slice(1).map((x) => (20 * Math.log10(x / h[0])).toFixed(1)).join(' ') }
}

test('thd accuracy', async () => {
  const circuit = spiceCircuit(audioNetlist, definitions, audioSimulation)
  const vin = circuit.sources.find((s) => s.net === 'VIN')!.element
  const sine = (a: number) => circuit.lines.map((l) => (l.startsWith(vin + ' ') ? `${vin} ${circuit.nodes.get('VIN')} 0 DC 0 SIN(0 ${a} 1000)` : l))
  for (const [opts, step, a] of [['', 1e-6, 0.364], ['reltol=1e-5', 1e-6, 0.364], ['reltol=1e-6 abstol=1e-15 vntol=1e-9', 0.5e-6, 0.364], ['reltol=1e-6 abstol=1e-15 vntol=1e-9', 1e-6, 0.364], ['reltol=1e-6 abstol=1e-15 vntol=1e-9', 1e-6, 0.0364]] as const) {
    const t0 = performance.now()
    const tr = await runInEngine([...sine(a), `.options interp ${opts}`, `.tran ${step} 20e-3 0 ${step}`, '.end'].join('\n'))
    const time = tr.vectors.find((x) => x.name === 'time')!.values as number[]
    const v = tr.vectors.find((x) => x.name === 'v(spk)')!.values as number[]
    console.log(opts, step, a, Math.round(performance.now() - t0), 'ms', JSON.stringify(harmonics(time, v, 1000, 10)))
  }
}, 300000)
