import fs from 'node:fs'
import { build, trim, S, type Vals } from './tr'
import { vals } from './bb'
import { AU } from './au.test'
import { runInEngine } from '../../simulation/spiceEngine'
const NETS: Record<string, (vo: string) => [string[], string]> = {
  geen: (vo) => [[], vo],
  'Z10/100n': (vo) => [[`R_Z ${vo} nz 10`, 'C_Z nz 0 100n'], vo],
  'Z4.7/220n': (vo) => [[`R_Z ${vo} nz 4.7`, 'C_Z nz 0 220n'], vo],
  'L2.2u//4.7': (vo) => [[`L_O ${vo} spk 2.2u`, `R_O ${vo} spk 4.7`], 'spk'],
  'Z10/100n+L2.2u//10': (vo) => [[`R_Z ${vo} nz 10`, 'C_Z nz 0 100n', `L_O ${vo} spk 2.2u`, `R_O ${vo} spk 10`], 'spk'],
  'Z10/100n+L4.7u//4.7': (vo) => [[`R_Z ${vo} nz 10`, 'C_Z nz 0 100n', `L_O ${vo} spk 4.7u`, `R_O ${vo} spk 4.7`], 'spk'],
}
const LOADS: Record<string, (n: string) => string[]> = {
  'open+1n': (n) => [`C_L ${n} 0 1n`], 'open+10n': (n) => [`C_L ${n} 0 10n`], 'open+100n': (n) => [`C_L ${n} 0 100n`], 'open+1u': (n) => [`C_L ${n} 0 1u`],
  '8R+10n': (n) => [`RL1 ${n} 0 8`, `C_L ${n} 0 10n`], '8R+1u': (n) => [`RL1 ${n} 0 8`, `C_L ${n} 0 1u`],
  'spk 3m 300p': (n) => [`C_CA ${n} 0 150p`, `L_CA ${n} s1 2.1u`, 'R_CA s1 s2 0.06', 'C_CB s2 0 150p', 'R_SP s2 s3 6.5', 'L_SP s3 0 0.5m'],
  'spk 10m 3n': (n) => [`C_CA ${n} 0 1.5n`, `L_CA ${n} s1 7u`, 'R_CA s1 s2 0.2', 'C_CB s2 0 1.5n', 'R_SP s2 s3 6.5', 'L_SP s3 0 0.5m'],
}
export async function cap2(tag: string, edits: Vals, iq: number, nets: string[]) {
  const v = { ...vals(AU), ...edits }; const { rv } = await trim({}, iq / 1000, v); const d = build({}, rv, 1, v)
  const out: string[] = []
  for (const net of nets) {
    const [extra, node] = NETS[net](d.vout)
    const row: string[] = []
    for (const [ln, lf] of Object.entries(LOADS)) {
      const lines = [...d.lines.filter((l) => l.split(' ')[0] !== 'RL1'), ...extra, ...lf(node)]
      const a = 2 / 11
      const r = await runInEngine([...lines, `V_IN ${d.vin} 0 DC 0 PULSE(${-a} ${a} 10u 200n 200n 49.8u 100u)`, '.options reltol=1e-4', '.tran 10n 300u 150u 10n', '.end'].join('\n'))
      const t = r.vectors.find((x) => x.name === 'time')!.values as number[]
      const y = r.vectors.find((x) => x.name.toLowerCase() === `v(${d.vout})`)!.values as number[]
      let rip = 0
      for (const [t0, t1] of [[175e-6, 200e-6], [225e-6, 250e-6], [275e-6, 300e-6]]) { let mx = -1e9, mn = 1e9; for (let i = 0; i < t.length; i++) if (t[i] > t0 && t[i] < t1) { mx = Math.max(mx, y[i]); mn = Math.min(mn, y[i]) } rip = Math.max(rip, mx - mn) }
      row.push(`${ln}: ${rip > 0.05 ? 'OSC ' + (rip).toFixed(1) + 'V' : 'ok'}`)
    }
    out.push(`${tag} | ${net} | ${row.join(', ')}`)
    fs.appendFileSync(`${S}/cap2.txt`, out[out.length - 1] + '\n')
  }
}
