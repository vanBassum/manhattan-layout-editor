import { it } from 'vitest'
import { evaluate, trim } from './amp'
import { finals } from './vars'
import type { Mod } from './amp'
const F: Mod = (k) => { finals[1][1](k); k.set('R9', '100'); k.set('R16', '100') }
it('final', async () => {
  let rv = 0
  await trim((k) => { F(k); const o = k.set; k.set = (el, v) => { if (el === 'RV1_1') rv = Number(v); o(el, v) } }, 18)
  console.log('RV1', (rv / 10000).toFixed(3))
  await evaluate('Robuust R9/R16 100', F, { thd: true, iq: 18 })
  await evaluate('Robuust R9/R16 100 WORST', (k) => { F(k); k.add('R_Z vout zob 10', 'C_Z zob 0 100n'); for (let i = 0; i < k.lines.length; i++) k.lines[i] = k.lines[i].replace(/\b(TF|CJC)=([\d.]+)([pfnE-]*)/gi, (_, p, v, u) => `${p}=${(parseFloat(v) * 2).toPrecision(3)}${u}`) }, { iq: 18 })
}, 900000)
