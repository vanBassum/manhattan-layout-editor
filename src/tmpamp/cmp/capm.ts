import fs from 'node:fs'
import { S } from './tr'
import { design, type Design } from './bench'
import { runInEngine } from '../../simulation/spiceEngine'
export const NET: Record<string, (d: Design) => [string[], string]> = {
  geen: (d) => [[], d.vout],
  zobel: (d) => [[`R_Z ${d.vout} nz 10`, 'C_Z nz 0 100n'], d.vout],
  zobelL: (d) => [[`R_Z ${d.vout} nz 10`, 'C_Z nz 0 100n', `L_O ${d.vout} spk 1u`, `R_O ${d.vout} spk 10`], 'spk'],
  zL22: (d) => [[`R_Z ${d.vout} nz 10`, 'C_Z nz 0 100n', `L_O ${d.vout} spk 2.2u`, `R_O ${d.vout} spk 10`], 'spk'],
  zL47: (d) => [[`R_Z ${d.vout} nz 10`, 'C_Z nz 0 100n', `L_O ${d.vout} spk 4.7u`, `R_O ${d.vout} spk 4.7`], 'spk'],
}
export async function matrix(base: string, net: string, edits: Record<string, string> = {}, tag = '') {
  const d = design(`${S}/${base}.json`)
  d.lines = d.lines.map((l) => { const k = l.split(' ')[0]; return edits[k] ? l.replace(/\S+$/, edits[k]) : l })
  const [extra, node] = NET[net](d)
  const out: string[] = []
  for (const open of [false, true]) for (const cl of ['0', '1n', '3.3n', '10n', '33n', '100n', '330n', '1u', '2.2u']) {
    const lines = [...d.lines, ...extra].map((x) => (x.split(' ')[0] === 'RL1' ? `RL1 ${node} 0 ${open ? '1meg' : '8'}` : x))
    if (cl !== '0') lines.push(`C_L ${node} 0 ${cl}`)
    // 10 kHz square 2 Vpk out with 200 ns edges: excites the loop
    const a = 2 / 11
    const r = await runInEngine([...lines, `V_IN ${d.vin} 0 DC 0 PULSE(${-a} ${a} 10u 200n 200n 49.8u 100u)`, '.options reltol=1e-4', '.tran 10n 400u 200u 10n', '.end'].join('\n'))
    const t = r.vectors.find((x) => x.name === 'time')!.values as number[]
    const y = r.vectors.find((x) => x.name.toLowerCase() === `v(${d.vout})`)!.values as number[]
    // ripple in the last 20 us of each half period (should be flat)
    let rip = 0
    for (const [t0, t1] of [[275e-6, 300e-6], [325e-6, 350e-6], [375e-6, 400e-6]]) { let mx = -1e9, mn = 1e9; for (let i = 0; i < t.length; i++) if (t[i] > t0 && t[i] < t1) { mx = Math.max(mx, y[i]); mn = Math.min(mn, y[i]) } rip = Math.max(rip, mx - mn) }
    out.push(`${base}${tag} ${net} ${open ? 'open' : '8R'} + ${cl}: rimpel ${(rip * 1e3).toFixed(1)} mVpp${rip > 0.05 ? '  OSCILLEERT' : ''}`)
    fs.writeFileSync(`${S}/capm_${base}${tag}_${net}.txt`, out.join('\n'))
  }
}
