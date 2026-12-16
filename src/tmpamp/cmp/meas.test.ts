import { it } from 'vitest'
import { design, type Design } from './bench'
import { runInEngine } from '../../simulation/spiceEngine'
const S = './scratchpad'
type Cx = { real: number; img: number }
const F = [20, 1e3, 1e5, 2e5, 3e5, 5e5, 7e5, 9.5e5, 1.2e6, 1.7e6, 2e6, 3e6, 4e6, 6e6, 7e6]
async function cl(d: Design, edit: (l: string[]) => void = () => {}) {
  const lines = [...d.lines]; edit(lines)
  const r = await runInEngine([...lines, `V_IN ${d.vin} 0 DC 0 AC 1`, '.ac dec 200 10 20meg', '.end'].join('\n'))
  const f = (r.vectors.find((v) => v.name === 'frequency')!.values as (Cx | number)[]).map((x) => (typeof x === 'number' ? x : x.real))
  const v = r.vectors.find((x) => x.name.toLowerCase() === `v(${d.vout})`)!.values as Cx[]
  const ph: number[] = []; v.forEach((x, i) => { let p = Math.atan2(x.img, x.real) * 180 / Math.PI; if (i) { while (p - ph[i - 1] > 180) p -= 360; while (p - ph[i - 1] < -180) p += 360 } ph.push(p) })
  return F.map((hz) => { const i = f.findIndex((x) => x >= hz); return `${(20 * Math.log10(Math.hypot(v[i].real, v[i].img))).toFixed(1)}/${ph[i].toFixed(0)}` }).join('  ')
}
const set = (ref: string, val: string) => (l: string[]) => { const i = l.findIndex((x) => x.split(' ')[0] === ref); const p = l[i].split(' '); p[p.length - 1] = val; l[i] = p.join(' ') }
it('meas', async () => {
  console.log('MEAS f      ', F.map((x) => String(x >= 1e6 ? x / 1e6 + 'M' : x >= 1e3 ? x / 1e3 + 'k' : x).padEnd(9)).join(' '))
  console.log('MEAS gemeten  20.7/3  20.7/0  21.3/-3  21.3/-10  20.9/-20  20.5/-35  19.8/-55  18.65/-75  18/-85  15/-102  13/-112  8/-137  3.7/-147  0/-150  -4/-163')
  const old = design(`${S}/old.json`)
  console.log('MEAS old C3=47p ', await cl(old))
  console.log('MEAS old C3=100p', await cl(old, set('C3', '100e-12')))
  console.log('MEAS old C3=150p', await cl(old, set('C3', '150e-12')))
  console.log('MEAS robuust    ', await cl(design(`${S}/full.json`)))
  console.log('MEAS optimized  ', await cl(design(`${S}/opt.json`)))
}, 600000)
