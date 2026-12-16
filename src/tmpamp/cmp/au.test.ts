import { it } from 'vitest'
import fs from 'node:fs'
import { finalist } from './bbf'
import { build, trim, S } from './tr'
import { vals, type Cfg } from './bb'
import { harmonics, noise, maxAt1pct, clip, outputImpedance, closedLoop } from './bench'
export const AU: Cfg = { R3: 270, R6: 300, R9: 47, R18: 33, R4: 22000, C3: 82, C8: 4.7, iq: 27, tau8: 0 }
it('audio now', async () => {
  await finalist('now', AU, {}, 'au')
  const v = vals(AU); const { rv } = await trim({}, AU.iq / 1000, v); const d = build({}, rv, 1, v)
  const out: Record<string, unknown> = {}
  const save = () => fs.writeFileSync(`${S}/au_extra.json`, JSON.stringify(out, null, 1))
  out.cl = await closedLoop(d); out.zout = await outputImpedance(d); out.noise = await noise(d); save()
  const thd: Record<string, unknown> = {}
  for (const hz of [1000, 20000]) for (const a of [0.3, 1, 3, 5, 8]) { const h = await harmonics(d, a, hz); thd[`${hz}_${a}`] = [h.thd, h.h2, h.h3] }
  out.thd = thd; save()
  out.clip = await clip(d); out.p1pct = await maxAt1pct(d); save()
}, 3600000)
