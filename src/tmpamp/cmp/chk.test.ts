import { it } from 'vitest'
import fs from 'node:fs'
import { design, dc, closedLoop } from './bench'
import { margins } from './bb'
const S = './scratchpad'
it('chk', async () => {
  const d = design(`${S}/bbP3.json`)
  const o = await dc(d); const m = await margins(d); const cl = await closedLoop(d)
  fs.writeFileSync(`${S}/chk.txt`, `Iq ${(o.iq * 1e3).toFixed(1)} mA off ${(o.offset * 1e3).toFixed(1)} mV | PM ${m.pm.toFixed(0)}@${m.pmAt} GM ${m.gm.toFixed(1)}@${m.gmAt} fu ${(m.fu / 1e6).toFixed(1)} | BW ${(cl.hi / 1e6).toFixed(2)} MHz`)
}, 600000)
