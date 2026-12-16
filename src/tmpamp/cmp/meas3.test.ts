import { it } from 'vitest'
import { design, type Design } from './bench'
import { runInEngine } from '../../simulation/spiceEngine'
const S = './scratchpad'
type Cx = { real: number; img: number }
const F = [1e5, 3e5, 5e5, 9.5e5, 1.7e6, 3e6, 6e6]
async function ac(d: Design, edit: (l: string[]) => void = () => {}) {
  const lines = [...d.lines]; edit(lines)
  const r = await runInEngine([...lines, `V_IN ${d.vin} 0 DC 0 AC 1`, '.ac dec 200 10 20meg', '.end'].join('\n'))
  const f = (r.vectors.find((v) => v.name === 'frequency')!.values as (Cx | number)[]).map((x) => (typeof x === 'number' ? x : x.real))
  const v = r.vectors.find((x) => x.name.toLowerCase() === `v(${d.vout})`)!.values as Cx[]
  let pk = -99, pkf = 0, f3 = 0; v.forEach((x, i) => { const g = 20 * Math.log10(Math.hypot(x.real, x.img)); if (f[i] > 1e4 && g > pk) { pk = g; pkf = f[i] } if (!f3 && f[i] > 1e4 && g < 20.83 - 3) f3 = f[i] })
  return F.map((hz) => { const i = f.findIndex((x) => x >= hz); return `${(20 * Math.log10(Math.hypot(v[i].real, v[i].img))).toFixed(1)}/${(Math.atan2(v[i].img, v[i].real) * 180 / Math.PI).toFixed(0)}`.padEnd(10) }).join('') + ` pk ${(pk - 20.83).toFixed(1)}dB@${(pkf / 1e6).toFixed(2)}M f3 ${(f3 / 1e6).toFixed(2)}M`
}
const slow = (names: string[], x: number) => (l: string[]) => { let cur = ''; for (let i = 0; i < l.length; i++) { const m = /^\.model\s+(\S+)/i.exec(l[i]); if (m) cur = m[1]; else if (!l[i].startsWith('+')) cur = ''; if (names.includes(cur)) l[i] = l[i].replace(/\b(TF|CJC|CJE)=([\d.]+(?:E-?\d+)?)([pfn]?)/gi, (_, p, v, u) => `${p}=${(parseFloat(v) * x).toPrecision(3)}${u}`) } }
it('meas3', async () => {
  const old = design(`${S}/old.json`)
  const fbNode = old.lines.find((x) => x.startsWith('R4 '))!.split(' ')[2]
  console.log('M3 f                 ', F.map((x) => (x / 1e6 + 'M').padEnd(10)).join(''))
  console.log('M3 gemeten           ', ['21.3/-3', '20.9/-20', '20.5/-35', '18.65/-75', '15/-102', '8/-137', '0/-150'].map((x) => x.padEnd(10)).join(''))
  console.log('M3 schema            ', await ac(old))
  for (const c of ['4.7p', '10p', '22p']) console.log(`M3 +${c} over R4`.padEnd(22), await ac(old, (l) => l.push(`C_X vout ${fbNode} ${c}`)))
  for (const x of [0.5, 2, 3]) console.log(`M3 BD139/140 C,TF x${x}`.padEnd(22), await ac(old, slow(['BD139', 'BD140'], x)))
  for (const x of [0.5, 2]) console.log(`M3 BC546/556 C,TF x${x}`.padEnd(22), await ac(old, slow(['BC546', 'BC556'], x)))
  for (const c of ['47p', '100p', '220p']) console.log(`M3 +${c} VAS-uit->GND`.padEnd(22), await ac(old, (l) => { const c3 = l.find((x) => x.startsWith('C3 '))!.split(' ')[2]; l.push(`C_X ${c3} 0 ${c}`) }))
}, 1800000)
