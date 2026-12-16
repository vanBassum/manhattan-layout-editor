import { it } from 'vitest'
import fs from 'node:fs'
import { build, trim, S, type Scale } from './tr'
import { vals, maxHF, type Cfg } from './bb'
import { square, harmonics } from './bench'
it('diag3', async () => {
  const c: Cfg = { R3: 330, R6: 120, R9: 47, R18: 68, R4: 22000, C3: 22, C8: 1.5, iq: 80, tau8: 0 }
  const v = vals(c); const { rv } = await trim({}, c.iq / 1000, v)
  const out: string[] = []
  const cases: Record<string, Scale> = { base: {}, 'Q8 TR/10': { Q8: { TR: 0.1 } }, 'Q8+Q12 TR/10': { Q8: { TR: 0.1 }, Q12: { TR: 0.1 } }, 'Q8+Q12 TF x2': { Q8: { TF: 2 }, Q12: { TF: 2 } } }
  for (const [k, sc] of Object.entries(cases)) {
    const d = build({}, rv, 1, v, sc)
    const s = await square(d, 5, 20e-9, 100000, 1e-9) as unknown as Record<string, Record<string, number>>
    const h = await harmonics(d, 4, 1e6)
    out.push(`${k}: 5V os +${s.rise.overshoot.toFixed(1)}/-${s.fall.overshoot.toFixed(1)}% | 1MHz 4Vpk THD ${h.thd.toFixed(2)}% | maxHF 1M ${(await maxHF(d, 1e6)).toFixed(1)}`)
    fs.writeFileSync(`${S}/diag3.txt`, out.join('\n'))
  }
}, 1800000)
