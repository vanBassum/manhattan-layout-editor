import { it } from 'vitest'
import { design } from './bench'
import { runInEngine } from '../../simulation/spiceEngine'
const S = './scratchpad'
it('osc', async () => {
  for (const n of ['old', 'full', 'opt']) for (const lv of [-5, 0, 5]) {
    const d = design(`${S}/${n}.json`)
    // input = DC step to lv/11 at t=1us (C1 passes it for ms), small 1 mV kick later
    const deck = [...d.lines, `V_IN ${d.vin} 0 DC 0 PWL(0 0 1u 0 1.05u ${lv / 11} 30u ${lv / 11} 30.02u ${lv / 11 + 0.001})`, '.tran 2n 80u 0 2n', '.end'].join('\n')
    const r = await runInEngine(deck)
    const t = r.vectors.find((v) => v.name === 'time')!.values as number[]
    const v = r.vectors.find((x) => x.name.toLowerCase() === `v(${d.vout})`)!.values as number[]
    let hi = -1e9, lo = 1e9, cross = 0, prev = 0
    const sel = t.map((x, i) => [x, i]).filter(([x]) => x > 50e-6).map(([, i]) => i)
    const mean = sel.reduce((a, i) => a + v[i], 0) / sel.length
    for (const i of sel) { hi = Math.max(hi, v[i]); lo = Math.min(lo, v[i]); const s = Math.sign(v[i] - mean); if (prev && s && s !== prev) cross++; if (s) prev = s }
    console.log('OSC', n, lv, 'mean', mean.toFixed(3), 'ripple pp', ((hi - lo) * 1000).toFixed(2), 'mV', 'f≈', (cross / 2 / 30e-6 / 1e6).toFixed(2), 'MHz')
  }
}, 900000)
