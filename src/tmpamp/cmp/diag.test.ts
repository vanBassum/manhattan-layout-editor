import { it } from 'vitest'
import fs from 'node:fs'
import { build, trim, S } from './tr'
import { vals, type Cfg } from './bb'
import { square, harmonics } from './bench'
const out: string[] = []
const strip = (x: Record<string, Record<string, number>>) => `os +${x.rise.overshoot.toFixed(1)}/-${x.fall.overshoot.toFixed(1)}% pk +${x.rise.peak10ns.toFixed(0)}/-${x.fall.peak10ns.toFixed(0)}`
it('diag', async () => {
  const C: Record<string, Cfg> = {
    A: { R3: 1000, R6: 1000, R9: 100, R18: 150, R4: 22000, C3: 22, C8: 2.2, iq: 18, tau8: 0 },
    P1: { R3: 180, R6: 100, R9: 39, R18: 100, R4: 22000, C3: 15, C8: 1, iq: 80, tau8: 0 },
    P3: { R3: 330, R6: 120, R9: 47, R18: 68, R4: 22000, C3: 22, C8: 1.5, iq: 80, tau8: 0 },
  }
  for (const [k, c] of Object.entries(C)) {
    const v = vals(c); const { rv } = await trim({}, c.iq / 1000, v); const d = build({}, rv, 1, v)
    for (const [amp, edge] of [[1, 20e-9], [2, 20e-9], [5, 20e-9], [5, 100e-9], [5, 300e-9], [8, 300e-9]] as [number, number][])
      out.push(`${k} step ${amp}V edge ${edge * 1e9}ns: ${strip(await square(d, amp, edge, 100000, 1e-9) as never)}`)
    for (const a of [2, 4, 6, 8, 9]) { const h = await harmonics(d, a, 1000); out.push(`${k} 1k ${a}Vpk THD ${h.thd.toFixed(4)} H2 ${h.h2.toFixed(4)} H3 ${h.h3.toFixed(4)} max ${h.max.toFixed(2)} min ${h.min.toFixed(2)}`) }
    // with C8 removed
    const v0 = { ...v, C8: '0' }; const d0 = build({}, rv, 1, v0); d0.fb = d0.fb.filter((r) => r !== 'C8')
    out.push(`${k} C8=0 step 5V 20ns: ${strip(await square(d0, 5, 20e-9, 100000, 1e-9) as never)}`)
    fs.writeFileSync(`${S}/diag.txt`, out.join('\n'))
  }
}, 3600000)
