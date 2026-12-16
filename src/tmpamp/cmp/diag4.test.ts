import { it } from 'vitest'
import fs from 'node:fs'
import { build, trim, S, type Scale } from './tr'
import { vals, maxHF, margins, corners, type Cfg } from './bb'
import { square, closedLoop } from './bench'
import { OUT } from './bbx'
it('diag4', async () => {
  const c: Cfg = { R3: 560, R6: 220, R9: 68, R18: 150, R4: 15000, C3: 15, C8: 1, iq: 50, tau8: 0 }
  const v = vals(c); const { rv } = await trim(OUT, c.iq / 1000, v)
  const out: string[] = []
  for (const x of [1, 2, 3]) {
    const sc: Scale = x === 1 ? {} : { Q8: { CJE: x }, Q12: { CJE: x } }
    const d = build(OUT, rv, 1, v, sc)
    const m = await margins(d); const cl = await closedLoop(d)
    const s = await square(d, 5, 20e-9, 100000, 1e-9) as unknown as Record<string, Record<string, number>>
    let cm = ''
    for (const [k, dd] of Object.entries(corners(OUT, rv, v, sc))) { const r = await margins(dd); cm += `${k} ${r.pm.toFixed(0)}/${r.gm.toFixed(1)} ` }
    out.push(`X3 CJE out x${x} (=${100 * x}p): PM/GM ${m.pm.toFixed(0)}/${m.gm.toFixed(1)} BW ${(cl.hi / 1e6).toFixed(2)} | ${cm}| 5V os +${s.rise.overshoot.toFixed(1)}/-${s.fall.overshoot.toFixed(1)}% | max 1M ${(await maxHF(d, 1e6)).toFixed(1)} 300k ${(await maxHF(d, 3e5)).toFixed(1)}`)
    fs.writeFileSync(`${S}/diag4.txt`, out.join('\n'))
  }
}, 1800000)
