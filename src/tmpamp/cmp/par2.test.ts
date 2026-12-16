import { it } from 'vitest'
import fs from 'node:fs'
import { build, trim, margins, S } from './tr'
// What in the KSA1381 (Cordell) costs margin: take its parameters one at a time back to BC556 values.
it('par ksa', async () => {
  const parts = { Q11: 'KSA1381' }
  const { rv } = await trim(parts, 0.0182)
  const log = (r: object) => fs.appendFileSync(`${S}/par.jsonl`, JSON.stringify({ tag: 'ksa', ...r }) + '\n')
  const m0 = await margins(build(parts, rv)); log({ g: 'Q11', q: '-', x: 1, pm: m0.pm, gm: m0.gm, pmAt: m0.pmAt, gmAt: m0.gmAt, fu: m0.fu })
  // KSA1381 Cordell: CJE 71p, CJC 8p, TF 900p, RB 17;  BC556: CJE 12.3p, CJC 10.8p (VJC .1), TF 560p, RB 1
  for (const [q, x] of [['CJE', 12.3 / 71], ['TF', 560 / 900], ['RB', 1 / 17], ['CJC', 0.5]] as [string, number][]) {
    const m = await margins(build(parts, rv, 1, {}, { Q11: { [q]: x } }))
    log({ g: 'Q11', q, x, pm: m.pm, gm: m.gm, pmAt: m.pmAt, gmAt: m.gmAt, fu: m.fu })
  }
}, 3600000)
