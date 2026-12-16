import { it } from 'vitest'
import fs from 'node:fs'
import { build, trim, S } from './tr'
import { vals } from './bb'
import { AU } from './au.test'
import { zout } from './zo'
import { runInEngine } from '../../simulation/spiceEngine'
it('zout + speaker', async () => {
  const v = vals(AU); const { rv } = await trim({}, AU.iq / 1000, v); const d = build({}, rv, 1, v)
  const out: string[] = []
  for (const l of [null, -1, 1, -5, 5]) { const z = await zout(d, l); out.push(`level ${l ?? 0}: Re(Zout) min ${z.minRe.toFixed(3)} ohm @ ${(z.fMin / 1e6).toFixed(2)} MHz, negatief ${(z.lo / 1e6).toFixed(2)}-${(z.hi / 1e6).toFixed(2)} MHz, Im ${z.X.toFixed(3)}`)
    if (l === null) fs.writeFileSync(`${S}/zo_curve_now.json`, JSON.stringify(z.curve)) }
  fs.writeFileSync(`${S}/zo1.txt`, out.join('\n'))
  // realistic speaker: Re 6.5 ohm + Le 0.5 mH (with 20 ohm eddy loss across Le... skip), cable: 3 m, 0.7 uH/m, 50/100 pF/m lumped pi
  const spk = (cpm: number, m: number) => [`C_CA ${d.vout} 0 ${cpm * m / 2}p`, `L_CA ${d.vout} spk ${0.7 * m}u`, `R_CA spk spk2 ${0.02 * m}`, `C_CB spk2 0 ${cpm * m / 2}p`, 'R_SP spk2 spk3 6.5', 'L_SP spk3 0 0.5m']
  for (const [cpm, m] of [[50, 1], [50, 3], [100, 3], [100, 10], [300, 10]]) {
    const lines = [...d.lines.filter((l) => l.split(' ')[0] !== 'RL1'), ...spk(cpm, m)]
    const a = 2 / 11
    const r = await runInEngine([...lines, `V_IN ${d.vin} 0 DC 0 PULSE(${-a} ${a} 10u 200n 200n 49.8u 100u)`, '.options reltol=1e-4', '.tran 10n 400u 200u 10n', '.end'].join('\n'))
    const t = r.vectors.find((x) => x.name === 'time')!.values as number[]
    const y = r.vectors.find((x) => x.name.toLowerCase() === `v(${d.vout})`)!.values as number[]
    // high-pass the waveform: deviation from 1-us moving average in the flat parts
    let rip = 0
    for (const [t0, t1] of [[275e-6, 300e-6], [325e-6, 350e-6], [375e-6, 400e-6]]) { let mx = -1e9, mn = 1e9; for (let i = 0; i < t.length; i++) if (t[i] > t0 && t[i] < t1) { mx = Math.max(mx, y[i]); mn = Math.min(mn, y[i]) } rip = Math.max(rip, mx - mn) }
    out.push(`speaker 6.5R+0.5mH via ${m} m kabel ${cpm} pF/m (${cpm * m} pF): rimpel ${(rip * 1e3).toFixed(1)} mVpp${rip > 0.05 ? ' OSCILLEERT' : ''}`)
    fs.writeFileSync(`${S}/zo1.txt`, out.join('\n'))
  }
}, 3600000)
