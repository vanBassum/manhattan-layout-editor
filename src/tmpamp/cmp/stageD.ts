import fs from 'node:fs'
import { trimmed, margins, S, type Cfg } from './opt'
import { harmonics, type Design } from './bench'
import { A } from './stageB'
const slowed = (d: Design, x: number): Design => {
  let cur = ''
  const lines = d.lines.map((l) => { const m = /^\.model\s+(\S+)/i.exec(l); if (m) cur = m[1]; else if (!l.startsWith('+')) cur = ''; return /^BC5[45]6$|^BD1[34][09]$/i.test(cur) ? l.replace(/\b(TF|CJC|CJE)=([\d.]+(?:E-?\d+)?)([pfn]?)/gi, (_, q, v, u) => `${q}=${(parseFloat(v) * x).toPrecision(3)}${u}`) : l })
  return { ...d, lines }
}
export const pick: Cfg = { ...A, C3: '82p', C8: '4.7p', R18: '33', R19: '33', R3: '270' }
const jobs: [string, Cfg, number][] = [
  ...['68p', '82p', '100p'].flatMap((c3) => ['3.3p', '4.7p', '6.8p'].map((c8) => [`C3 ${c3} C8 ${c8}`, { ...pick, C3: c3, C8: c8 }, 0.02] as [string, Cfg, number])),
  ...[0.010, 0.015, 0.027, 0.035].map((iq) => [`Iq ${iq * 1000}mA`, pick, iq] as [string, Cfg, number]),
]
export async function stageD(part: number, of: number) {
  for (const [i, [name, cfg, iq]] of jobs.entries()) {
    if (i % of !== part) continue
    const { d } = await trimmed(cfg, iq)
    const m = await margins(d, [null, -2.5, 2.5, -8, 8])
    const w = await margins(slowed(d, 1.5), [null, -2.5, 2.5, -8, 8])
    const t: Record<string, number> = {}
    for (const [hz, a] of [[1000, 1], [1000, 8], [20000, 1], [20000, 8]]) t[`${hz / 1000}k_${a}`] = (await harmonics(d, a, hz)).thd
    const r = { name, iq, pm: m.pm, gm: m.gm, t20k: m.t20k, slowPm: w.pm, slowGm: w.gm, thd: t }
    console.log('D', JSON.stringify(r)); fs.appendFileSync(`${S}/stageD.jsonl`, JSON.stringify(r) + '\n')
  }
}
