import { it } from 'vitest'
import fs from 'node:fs'
import { build, trim, S } from './tr'
import { vals, type Cfg } from './bb'
import { square } from './bench'
it('diag2', async () => {
  const c: Cfg = { R3: 1000, R6: 1000, R9: 100, R18: 150, R4: 22000, C3: 22, C8: 2.2, iq: 18, tau8: 0 }
  const v = vals(c); const { rv } = await trim({}, c.iq / 1000, v); const d = build({}, rv, 1, v)
  const out: string[] = []
  for (const amp of [2, 5]) {
    const r = await square(d, amp, 300e-9, 100000, 5e-9) as unknown as { t: number[]; v: number[]; high: number; low: number }
    out.push(`amp ${amp} high ${r.high.toFixed(3)} low ${r.low.toFixed(3)}`)
    const T = 1e-5, tr = 1.25 * T
    for (let k = 0; k < r.t.length; k++) { const tt = r.t[k] - tr; if (tt > -0.3e-6 && tt < 4e-6 && k % 8 === 0) out.push(`${(tt * 1e6).toFixed(3)} ${r.v[k].toFixed(3)}`) }
  }
  fs.writeFileSync(`${S}/diag2.txt`, out.join('\n'))
}, 600000)
