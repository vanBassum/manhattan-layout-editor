import { it } from 'vitest'
import fs from 'node:fs'
import { build, trim, S } from './tr'
import { vals, margins } from './bb'
import { AU } from './au.test'
import { runInEngine } from '../../simulation/spiceEngine'
type Cx = { real: number; img: number } | number
const mag = (x: Cx) => (typeof x === 'number' ? Math.abs(x) : Math.hypot(x.real, x.imag ?? (x as { img: number }).img))
it('audio extra', async () => {
  const v = vals(AU); const { rv } = await trim({}, AU.iq / 1000, v); const d = build({}, rv, 1, v)
  const out: Record<string, unknown> = {}
  const save = () => fs.writeFileSync(`${S}/au_extra2.json`, JSON.stringify(out, null, 1))
  out.supplyLines = d.lines.filter((l) => /^V/i.test(l))
  // PSRR: 1 V AC on one rail, output in dB
  for (const rail of ['V+', 'V-']) {
    const node = d.n(rail)
    const lines = d.lines.map((l) => (l.split(' ')[0].toUpperCase() === `V_${node}`.toUpperCase() ? `${l} AC 1` : l))
    const r = await runInEngine([...lines, `V_IN ${d.vin} 0 DC 0`, '.ac dec 20 10 1meg', '.end'].join('\n'))
    const f = (r.vectors.find((x) => x.name === 'frequency')!.values as Cx[]).map((x) => (typeof x === 'number' ? x : x.real))
    const vo = r.vectors.find((x) => x.name.toLowerCase() === `v(${d.vout})`)!.values as Cx[]
    const at = (hz: number) => 20 * Math.log10(mag(vo[f.findIndex((x) => x >= hz * 0.999)]))
    out[`psrr_${rail}`] = { '100': at(100), '1k': at(1000), '20k': at(20000), '100k': at(1e5) }
  }
  save()
  const load = async (name: string, edit: (l: string[]) => string[]) => { const m = await margins({ ...d, lines: edit([...d.lines]) }); out[name] = { pm: m.pm, gm: m.gm, pmAt: m.pmAt, gmAt: m.gmAt, fu: m.fu }; save() }
  const noRL = (l: string[]) => l.map((x) => (x.split(' ')[0] === 'RL1' ? x.replace(/\S+$/, '1meg') : x))
  for (const c of ['10n', '100n', '470n', '2.2u']) {
    await load(`8R+${c}`, (l) => [...l, `C_L ${d.vout} 0 ${c}`])
  }
  await load('open', noRL)
  await load('open+100n', (l) => [...noRL(l), `C_L ${d.vout} 0 100n`])
}, 3600000)
