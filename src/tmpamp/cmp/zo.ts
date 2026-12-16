// Temporary: closed-loop output impedance (looking into VOUT), speaker-like load (8R via 1 H: DC current, open at HF).
import fs from 'node:fs'
import { S } from './tr'
import { type Design } from './bench'
import { runInEngine } from '../../simulation/spiceEngine'
type Cx = { real: number; img: number } | number
const re = (x: Cx) => (typeof x === 'number' ? x : x.real), im = (x: Cx) => (typeof x === 'number' ? 0 : x.img)
/** Re/Im of Zout from 10 kHz to 200 MHz with the output held at `level` V by forcing the input. */
export async function zout(d: Design, level: number | null) {
  let lines = d.lines.map((x) => (x.split(' ')[0] === 'RL1' ? x.replace(/^RL1 (\S+) (\S+) \S+$/, 'RL1 $1 rlx 8\nL_RL rlx $2 1') : x)).flatMap((l) => l.split('\n'))
  if (level !== null) {
    const c2 = lines.findIndex((l) => /^C2 /i.test(l)); const p2 = lines[c2].split(' '); lines[c2] = `V_C2 ${p2[1] === '0' ? p2[2] : p2[1]} 0 DC 0`
    const r1 = lines.findIndex((l) => /^R1 /i.test(l)); const p1 = lines[r1].split(' '); lines[r1] = `V_B ${p1[1] === '0' ? p1[2] : p1[1]} 0 DC ${level / 11}`
  }
  lines = [...lines, `V_IN ${d.vin} 0 DC 0`, `I_Z 0 ${d.vout} DC 0 AC 1`, '.ac dec 60 10k 200meg', '.end']
  const r = await runInEngine(lines.join('\n'))
  const f = (r.vectors.find((x) => x.name === 'frequency')!.values as Cx[]).map(re)
  const v = r.vectors.find((x) => x.name.toLowerCase() === `v(${d.vout})`)!.values as Cx[]
  let minRe = Infinity, fMin = NaN, lo = NaN, hi = NaN
  for (let i = 0; i < f.length; i++) { const R = re(v[i]); if (R < minRe) { minRe = R; fMin = f[i] } if (R < 0) { if (isNaN(lo)) lo = f[i]; hi = f[i] } }
  // reactance at fMin: the C that resonates there
  const X = im(v[f.indexOf(fMin)])
  return { minRe, fMin, lo, hi, X, curve: f.map((x, i) => [x, re(v[i]), im(v[i])]) }
}
export const LVZ = [null, -1, 1, -2.5, 2.5, -5, 5, -8, 8]
export async function zscan(d: Design) {
  let worst = { minRe: Infinity, fMin: NaN, lo: NaN, hi: NaN, level: 0, X: 0 }
  for (const l of LVZ) { const z = await zout(d, l); if (z.minRe < worst.minRe) worst = { minRe: z.minRe, fMin: z.fMin, lo: z.lo, hi: z.hi, level: l ?? 0, X: z.X } }
  return worst
}
export const logz = (f: string, r: object) => fs.appendFileSync(`${S}/${f}`, JSON.stringify(r) + '\n')
