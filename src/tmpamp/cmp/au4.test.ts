import { it } from 'vitest'
import fs from 'node:fs'
import { build, trim, S } from './tr'
import { vals, margins } from './bb'
import { AU } from './au.test'
import { harmonics } from './bench'
import { runInEngine } from '../../simulation/spiceEngine'
it('zobel', async () => {
  const v = vals(AU); const { rv } = await trim({}, AU.iq / 1000, v); const d0 = build({}, rv, 1, v)
  const out: string[] = []
  const variants: Record<string, (cl: string | null) => string[]> = {}
  const withLoad = (lines: string[], node: string, cl: string | null, open = false) => {
    const l = lines.map((x) => (x.split(' ')[0] === 'RL1' ? (open ? `RL1 ${node} 0 1meg` : `RL1 ${node} 0 8`) : x))
    return cl ? [...l, `C_L ${node} 0 ${cl}`] : l
  }
  for (const [name, extra, node] of [
    ['geen', [] as string[], d0.vout],
    ['Zobel 10R+100n', [`R_Z ${d0.vout} nz 10`, `C_Z nz 0 100n`], d0.vout],
    ['Zobel + L 1u//10R', [`R_Z ${d0.vout} nz 10`, `C_Z nz 0 100n`, `L_O ${d0.vout} spk 1u`, `R_O ${d0.vout} spk 10`], 'spk'],
    ['Zobel + L 2.2u//10R', [`R_Z ${d0.vout} nz 10`, `C_Z nz 0 100n`, `L_O ${d0.vout} spk 2.2u`, `R_O ${d0.vout} spk 10`], 'spk'],
  ] as [string, string[], string][]) {
    for (const [cl, open] of [[null, false], ['10n', false], ['100n', false], ['1u', false], [null, true], ['100n', true]] as [string | null, boolean][]) {
      const lines = withLoad([...d0.lines, ...extra], node, cl, open)
      const m = await margins({ ...d0, lines })
      let tr = ''
      if (cl) {
        const r = await runInEngine([...lines, `V_IN ${d0.vin} 0 DC 0 SIN(0 ${2 / 11} 1000)`, '.options reltol=1e-4', '.tran 50n 2.5m 2m 50n', '.end'].join('\n'))
        const t = r.vectors.find((x) => x.name === 'time')!.values as number[]
        const y = r.vectors.find((x) => x.name.toLowerCase() === `v(${d0.vout})`)!.values as number[]
        let hf = 0; for (let i = 0; i < t.length; i += Math.max(1, Math.floor(t.length / 20000))) { let s = 0, n = 0; for (let j = i; j < t.length && t[j] - t[i] < 400e-9; j++) { s += y[j]; n++ } if (n > 3) hf = Math.max(hf, Math.abs(y[i] - s / n)) }
        tr = ` | tran rimpel ${(hf * 1e3).toFixed(0)} mV`
      }
      out.push(`${name.padEnd(20)} last ${open ? 'open' : '8R'}${cl ? '+' + cl : ''}: PM ${m.pm.toFixed(0)}@${m.pmAt} GM ${m.gm.toFixed(1)}@${m.gmAt}${tr}`)
      fs.writeFileSync(`${S}/au4.txt`, out.join('\n'))
    }
    if (name !== 'geen') { const lines = withLoad([...d0.lines, ...extra], node, null); const h = await harmonics({ ...d0, lines }, 8, 20000); out.push(`${name} THD 20k 8Vpk ${h.thd.toFixed(4)}`) }
  }
  fs.writeFileSync(`${S}/au4.txt`, out.join('\n'))
}, 3600000)
