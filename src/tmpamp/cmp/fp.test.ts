import { it } from 'vitest'
import { design, harmonics } from './bench'
const S = './scratchpad'
for (const n of ['old', 'full', 'opt']) it(n, async () => {
  const d = design(`${S}/${n}.json`)
  if (process.env.TIGHT) {
    for (const [a, hz] of [[1, 1000], [5, 1000], [8, 20000]]) { const h = await harmonics(d, a, hz); console.log('TIGHT', n, a, hz, h.thd.toPrecision(3), h.h2.toPrecision(3), h.h3.toPrecision(3)) }
    return
  }
  // highest frequency where an 8 Vpk sine stays at or below 1 % THD
  let lo = Math.log(20e3), hi = Math.log(2e6)
  for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; const h = await harmonics(d, 8, Math.exp(m)); if (h.thd > 1 || h.peak < 8 * 0.707) hi = m; else lo = m }
  const h = await harmonics(d, 8, Math.exp(lo))
  console.log('FPBW', n, (Math.exp(lo) / 1e3).toFixed(0), 'kHz thd', h.thd.toFixed(2), 'pk', h.peak.toFixed(2))
}, 1800000)
