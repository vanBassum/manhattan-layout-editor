import { it } from 'vitest'
import fs from 'node:fs'
import { design, square } from './bench'
const S = './scratchpad'
it('dbg', async () => {
  const out: Record<string, unknown> = {}
  for (const n of ['old', 'full', 'opt']) {
    const d = design(`${S}/${n}.json`)
    for (const amp of [5, 6]) {
      const s = await square(d, amp, 20e-9, 20000, 2e-9)
      const T = 50e-6
      const wave = (t0: number) => [0, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.5, 2].map((dt) => { const i = s.t.findIndex((x) => x >= t0 + dt * 1e-6); return s.v[i].toFixed(2) }).join(' ')
      // sustained slope: steepest 100 ns chord
      const sus = (t0: number, sgn: number) => { let m = 0; const idx = s.t.map((x, i) => [x, i]).filter(([x]) => x >= t0 && x < t0 + 5e-6).map(([, i]) => i); for (let a = 0, b = 0; a < idx.length; a++) { while (b < idx.length - 1 && s.t[idx[b]] - s.t[idx[a]] < 100e-9) b++; if (s.t[idx[b]] - s.t[idx[a]] >= 100e-9) m = Math.max(m, sgn * (s.v[idx[b]] - s.v[idx[a]]) / (s.t[idx[b]] - s.t[idx[a]])) } return m / 1e6 }
      const r = { high: s.high, low: s.low, rise: s.rise, fall: s.fall, sus100r: sus(1.25 * T, 1), sus100f: sus(1.75 * T, -1), wr: wave(1.25 * T + 10e-9), wf: wave(1.75 * T + 10e-9) }
      out[`${n}_${amp}`] = r
      console.log('SQ', n, amp, `R 2080 ${r.rise.sr2080.toFixed(1)} sus100 ${r.sus100r.toFixed(1)} pk10 ${r.rise.peak10ns.toFixed(1)} os ${r.rise.overshoot.toFixed(1)} st ${r.rise.settle.toFixed(2)} | F 2080 ${r.fall.sr2080.toFixed(1)} sus100 ${r.sus100f.toFixed(1)} pk10 ${r.fall.peak10ns.toFixed(1)} os ${r.fall.overshoot.toFixed(1)} st ${r.fall.settle.toFixed(2)}\n   wr ${r.wr}\n   wf ${r.wf}`)
    }
  }
  fs.writeFileSync(`${S}/res_sq.json`, JSON.stringify(out, null, 1))
}, 900000)
