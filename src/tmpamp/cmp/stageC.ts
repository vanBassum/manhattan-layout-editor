import fs from 'node:fs'
import { score, trimmed, margins, S, type Cfg } from './opt'
import { harmonics, noise, closedLoop, type Design } from './bench'
import { A } from './stageB'
const slowed = (d: Design, x: number): Design => {
  let cur = ''
  const lines = d.lines.map((l) => { const m = /^\.model\s+(\S+)/i.exec(l); if (m) cur = m[1]; else if (!l.startsWith('+')) cur = ''; return /^BC5[45]6$|^BD1[34][09]$/i.test(cur) ? l.replace(/\b(TF|CJC|CJE)=([\d.]+(?:E-?\d+)?)([pfn]?)/gi, (_, q, v, u) => `${q}=${(parseFloat(v) * x).toPrecision(3)}${u}`) : l })
  return { ...d, lines }
}
export const finalists: [string, Cfg][] = [
  ['huidig', {}],
  ['A', A],
  ...[['33p', '2.2p', '68', '150'], ['33p', '2.2p', '68', '270'], ['68p', '4.7p', '33', '270'], ['82p', '4.7p', '33', '150'], ['33p', '2.2p', '100', '150'], ['47p', '2.2p', '68', '150'], ['82p', '4.7p', '33', '270'], ['47p', '4.7p', '100', '150'], ['68p', '4.7p', '68', '150']]
    .map(([c3, c8, rd, r3]) => [`${c3} ${c8} ${rd} ${r3}`, { ...A, C3: c3, C8: c8, R18: rd, R19: rd, R3: r3 }] as [string, Cfg]),
]
export async function stageC(part: number, of: number) {
  for (const [i, [name, cfg]] of finalists.entries()) {
    if (i % of !== part) continue
    const { d } = await trimmed(cfg, 0.02)
    const cl = await closedLoop(d)
    const t: Record<string, number> = {}
    for (const hz of [1000, 20000]) for (const a of [1, 5, 8]) { const h = await harmonics(d, a, hz); t[`${hz / 1000}k_${a}`] = h.thd; t[`${hz / 1000}k_${a}_h2`] = h.h2; t[`${hz / 1000}k_${a}_h3`] = h.h3 }
    const nz = await noise(d)
    const w = await margins(slowed(d, 1.5), [null, -2.5, 2.5, -8, 8])
    const r = { name, cfg, bw: cl.hi, peak: cl.peak, thd: t, noise: nz.rms, slowPm: w.pm, slowGm: w.gm }
    console.log('C', JSON.stringify(r))
    fs.appendFileSync(`${S}/stageC.jsonl`, JSON.stringify(r) + '\n')
  }
}
void score
