import { it } from 'vitest'
import { design, type Design } from './bench'
import { runInEngine } from '../../simulation/spiceEngine'
const S = './scratchpad'
type Cx = { real: number; img: number }
const F = [1e5, 3e5, 5e5, 9.5e5, 1.7e6, 3e6, 6e6]
const noLoad = (l: string[]) => { const i = l.findIndex((x) => x.startsWith('RL1 ')); l[i] = l[i].replace(/ 8$/, ' 1e9') }
async function ac(d: Design, edit: (l: string[]) => void = () => {}) {
  const lines = [...d.lines]; edit(lines)
  const r = await runInEngine([...lines, `V_IN ${d.vin} 0 DC 0 AC 1`, '.ac dec 200 10 20meg', '.end'].join('\n'))
  const f = (r.vectors.find((v) => v.name === 'frequency')!.values as (Cx | number)[]).map((x) => (typeof x === 'number' ? x : x.real))
  const v = r.vectors.find((x) => x.name.toLowerCase() === `v(${d.vout})`)!.values as Cx[]
  let pk = -99, pkf = 0; v.forEach((x, i) => { const g = 20 * Math.log10(Math.hypot(x.real, x.img)); if (f[i] > 1e4 && g > pk) { pk = g; pkf = f[i] } })
  return F.map((hz) => { const i = f.findIndex((x) => x >= hz); return `${(20 * Math.log10(Math.hypot(v[i].real, v[i].img))).toFixed(1)}/${(Math.atan2(v[i].img, v[i].real) * 180 / Math.PI).toFixed(0)}` }).join('  ') + `   peak ${pk.toFixed(1)}dB@${(pkf / 1e6).toFixed(2)}M`
}
async function sine(d: Design, hz: number, a: number, edit: (l: string[]) => void = () => {}) {
  const lines = [...d.lines]; edit(lines)
  const per = 30, use = 10
  const r = await runInEngine([...lines, `V_IN ${d.vin} 0 DC 0 SIN(0 ${a} ${hz})`, `.tran ${1 / hz / 400} ${per / hz} ${(per - use) / hz} ${1 / hz / 400}`, '.end'].join('\n'))
  const t = r.vectors.find((v) => v.name === 'time')!.values as number[]
  const v = r.vectors.find((x) => x.name.toLowerCase() === `v(${d.vout})`)!.values as number[]
  let c = 0, s = 0, n = 0
  for (let i = 1; i < t.length; i++) if (t[i] >= (per - use) / hz) { const dt = t[i] - t[i - 1], w = 2 * Math.PI * hz * t[i]; c += v[i] * Math.cos(w) * dt; s += v[i] * Math.sin(w) * dt; n += dt }
  const amp = 2 * Math.hypot(c, s) / n, ph = Math.atan2(c, s) * 180 / Math.PI
  return `${(20 * Math.log10(amp / a)).toFixed(1)}/${ph.toFixed(0)}`
}
it('meas2', async () => {
  const old = design(`${S}/old.json`)
  console.log('M2 f            ', F.map((x) => String(x / 1e6) + 'M').join('  '))
  console.log('M2 gemeten       21.3/-3  20.9/-20  20.5/-35  18.65/-75  15/-102  8/-137  0/-150')
  console.log('M2 old 8Ω AC    ', await ac(old))
  console.log('M2 old open AC  ', await ac(old, noLoad))
  for (const load of [true, false]) for (const a of [0.01, 0.05, 0.1, 0.3]) {
    const row: string[] = []
    for (const hz of F) row.push(await sine(old, hz, a, load ? () => {} : noLoad))
    console.log(`M2 old ${load ? '8Ω ' : 'open'} tran ${a * 2 * 1000}mVpp in`, row.join('  '))
  }
}, 1800000)
