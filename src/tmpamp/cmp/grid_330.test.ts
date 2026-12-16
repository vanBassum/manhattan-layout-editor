import { it } from 'vitest'
import fs from 'node:fs'
import { build, trim, margins, S } from './tr'
import { closedLoop } from './bench'
it('grid 330', async () => {
  for (const c3 of ['8.2p', '10p', '12p', '15p', '18p', '22p', '27p']) for (const c8 of ['0', '1p', '1.5p', '2.2p', '3.3p', '4.7p']) {
    const vals = { R6: '330', C3: c3, C8: c8 }
    const { rv, iq } = await trim({}, 0.0182, vals)
    const d = build({}, rv, 1, vals)
    const m = await margins(d)
    const cl = await closedLoop(d)
    fs.appendFileSync(`${S}/grid.jsonl`, JSON.stringify({ vals, rv, iq, pm: m.pm, gm: m.gm, pmAt: m.pmAt, gmAt: m.gmAt, fu: m.fu, t20k: m.t20k, bw: cl.hi, peak: cl.peak, peakHz: cl.peakHz }) + '\n')
  }
}, 3600000)
