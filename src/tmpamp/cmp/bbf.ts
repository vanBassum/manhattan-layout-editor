import fs from 'node:fs'
import { nominal, robust, full, vals, type Cfg } from './bb'
import { build, S, type Parts } from './tr'
import { runInEngine } from '../../simulation/spiceEngine'
export async function power(c: Cfg, rv: number, parts: Parts = {}) {
  const d = build(parts, rv, 1, vals(c))
  const refs = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10', 'q11', 'q12']
  const r = await runInEngine([...d.lines, `V_IN ${d.vin} 0 DC 0`, `.save all ${refs.map((q) => `@${q}[ic]`).join(' ')}`, '.op', '.end'].join('\n'))
  const g = (n: string) => { const v = r.vectors.find((x) => x.name.toLowerCase() === n.toLowerCase()); const x = v?.values[0] as number | { real: number }; return typeof x === 'number' ? x : x?.real ?? NaN }
  const out: Record<string, number[]> = {}
  for (const q of refs) { const l = d.lines.find((x) => x.split(' ')[0].toLowerCase() === q)!.split(' '); const ic = g(`i(@${q}[ic])`); const vce = g(`v(${l[1]})`) - g(`v(${l[3]})`); out[q] = [+(ic * 1e3).toFixed(2), +vce.toFixed(1), +Math.abs(ic * vce * 1e3).toFixed(0)] }
  return out
}
export async function finalist(name: string, c: Cfg, parts: Parts = {}, file = 'bb_final') {
  const out: Record<string, unknown> = { name, cfg: c, parts }
  const save = () => fs.writeFileSync(`${S}/${file}_${name}.json`, JSON.stringify(out, null, 1))
  const n = await nominal(c, parts); out.nom = n; save()
  out.pw = await power(c, n.rv, parts); save()
  out.rob = await robust(c, n.rv, parts); save()
  out.full = await full(c, n.rv, parts); out.done = true; save()
}
