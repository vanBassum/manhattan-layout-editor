import { it } from 'vitest'
import { trim, thd, step, quiescent } from './amp'
import { finals } from './vars'
const [name, raw] = finals[2]
it(name, async () => {
  let rv = 0
  const mod = await trim((k) => { raw(k); const orig = k.set; k.set = (el, v) => { if (el === 'RV1_1') rv = Number(v); orig(el, v) } }, 18)
  const q = await quiescent(mod)
  console.log(`FIN 2 ${name.padEnd(18)} RV1 ${(rv / 10000).toFixed(3)} Iq ${q.iq.toFixed(0)}mA`)
  const h20 = await thd(mod, 0.82, 20000)
  console.log(`FIN 2 ${name.padEnd(18)} 9Vpk THD20k ${h20.thd.toFixed(4)}%`)
  const h1 = await thd(mod, 0.82, 1000, 4, 2)
  console.log(`FIN 2 ${name.padEnd(18)} 9Vpk THD1k ${h1.thd.toFixed(4)}%`)
  const sq = await step(mod, 0.85, 1e-6)
  console.log(`FIN 2 ${name.padEnd(18)} sq9V os ${sq.overshoot.toFixed(1)}% ring ${sq.ringHigh.toFixed(3)}/${sq.ringLow.toFixed(3)} top ${sq.top.toFixed(2)} bot ${sq.bottom.toFixed(2)} SR ${sq.slew.toFixed(1)}`)
}, 1200000)
