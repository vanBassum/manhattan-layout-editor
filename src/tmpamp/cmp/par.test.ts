import { it } from 'vitest'
import fs from 'node:fs'
import { build, trim, margins, S, type Parts } from './tr'
const GROUPS: Record<string, string[]> = { Q11: ['Q11'], Q9: ['Q9'], 'Q8+Q12': ['Q8', 'Q12'], Q6: ['Q6'] }
async function scan(tag: string, parts: Parts) {
  const { rv } = await trim(parts, 0.0182)
  const base = await margins(build(parts, rv))
  const log = (r: object) => fs.appendFileSync(`${S}/par.jsonl`, JSON.stringify({ tag, ...r }) + '\n')
  log({ g: '-', q: '-', x: 1, pm: base.pm, gm: base.gm, pmAt: base.pmAt, gmAt: base.gmAt, fu: base.fu })
  for (const [g, refs] of Object.entries(GROUPS)) for (const q of ['CJC', 'CJE', 'TF', 'RB']) for (const x of [0.5, 2]) {
    const sc = Object.fromEntries(refs.map((r) => [r, { [q]: x }]))
    const m = await margins(build(parts, rv, 1, {}, sc))
    log({ g, q, x, pm: m.pm, gm: m.gm, pmAt: m.pmAt, gmAt: m.gmAt, fu: m.fu })
  }
}
it('par base', () => scan('base', {}), 3600000)
