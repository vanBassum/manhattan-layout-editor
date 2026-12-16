import { it } from 'vitest'
import fs from 'node:fs'
import { build, trim, S } from './tr'
import { vals } from './bb'
import { AU } from './au.test'
import { runInEngine } from '../../simulation/spiceEngine'
it('cap load tran', async () => {
  const v = vals(AU); const { rv } = await trim({}, AU.iq / 1000, v); const d = build({}, rv, 1, v)
  const out: string[] = []
  for (const c of ['3.3n', '10n', '100n', '1u']) {
    const lines = c === '0' ? d.lines : [...d.lines, `C_L ${d.vout} 0 ${c}`]
    // 1 kHz sine 2 Vpk out, look at 20-500 kHz+ content: max deviation from ideal sine over last cycle
    const r = await runInEngine([...lines, `V_IN ${d.vin} 0 DC 0 SIN(0 ${2 / 11} 1000)`, '.options reltol=1e-4', '.tran 20n 3m 2m 20n', '.end'].join('\n'))
    const t = r.vectors.find((x) => x.name === 'time')!.values as number[]
    const y = r.vectors.find((x) => x.name.toLowerCase() === `v(${d.vout})`)!.values as number[]
    // HF ripple: difference between sample and 200-ns moving average
    let hf = 0
    for (let i = 0; i < t.length; i += Math.max(1, Math.floor(t.length / 20000))) { let s = 0, n = 0; for (let j = i; j < t.length && t[j] - t[i] < 400e-9; j++) { s += y[j]; n++ } if (n > 3) hf = Math.max(hf, Math.abs(y[i] - s / n)) }
    let mx = -1e9, mn = 1e9; for (const q of y) { if (q > mx) mx = q; if (q < mn) mn = q }
    out.push(`C_L ${c}: punten ${t.length} max ${mx.toFixed(2)} min ${mn.toFixed(2)} HF-rimpel ${(hf * 1e3).toFixed(1)} mV`)
    fs.writeFileSync(`${S}/au3.txt`, out.join('\n'))
  }
}, 3600000)
