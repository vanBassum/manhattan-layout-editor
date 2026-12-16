import { test } from 'vitest'
import { audioNetlist, audioSimulation, definitions } from './audio'
import { spiceCircuit } from '../simulation/spiceNetlist'
import { runInEngine } from '../simulation/spiceEngine'

test('feasibility', async () => {
  const circuit = spiceCircuit(audioNetlist, definitions, audioSimulation)
  const vin = circuit.sources.find((s) => s.net === 'VIN')!.element
  const out = circuit.nodes.get('SPK')!
  const swap = (line: string) => (line.startsWith(vin + ' ') ? `${vin} ${circuit.nodes.get('VIN')} 0 DC 0 AC 1` : line)
  const base = circuit.lines.map(swap)
  let t = performance.now()
  const noise = await runInEngine([...base, `.noise v(${out}) ${vin} dec 10 20 20k`, '.end'].join('\n'))
  console.log('noise', Math.round(performance.now() - t), noise.vectors.map((v) => `${v.name}:${v.values.length}:${JSON.stringify(v.values[0])}`).join(' | '))
  t = performance.now()
  const op = await runInEngine([...base, '.options temp=50', '.op', '.end'].join('\n'))
  const op25 = await runInEngine([...base, '.op', '.end'].join('\n'))
  const pick = (r: typeof op) => r.vectors.filter((v) => /v\(spk\)|^i\(/i.test(v.name)).map((v) => `${v.name}=${v.values[0]}`).join(' ')
  console.log('op', Math.round(performance.now() - t), '\n50:', pick(op), '\n25:', pick(op25))
  t = performance.now()
  const sine = circuit.lines.map((l) => (l.startsWith(vin + ' ') ? `${vin} ${circuit.nodes.get('VIN')} 0 DC 0 SIN(0 0.364 1000)` : l))
  const tr = await runInEngine([...sine, '.options interp', `.tran 1e-6 10e-3 0 1e-6`, '.end'].join('\n'))
  console.log('tran', Math.round(performance.now() - t), tr.vectors.map((v) => `${v.name}:${v.values.length}`).join(' '))
}, 300000)
