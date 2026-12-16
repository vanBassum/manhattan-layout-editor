import { it } from 'vitest'
import { trimmed, margins } from './opt'
import { pick } from './stageD'
import { clip, maxAt1pct, harmonics, type Design } from './bench'
const slowed = (d: Design, x: number): Design => { let cur = ''; return { ...d, lines: d.lines.map((l) => { const m = /^\.model\s+(\S+)/i.exec(l); if (m) cur = m[1]; else if (!l.startsWith('+')) cur = ''; return /^BC5[45]6$|^BD1[34][09]$/i.test(cur) ? l.replace(/\b(TF|CJC|CJE)=([\d.]+(?:E-?\d+)?)([pfn]?)/gi, (_, q, v, u) => `${q}=${(parseFloat(v) * x).toPrecision(3)}${u}`) : l }) } }
for (const r9 of ['47', '68', '100']) it(r9, async () => {
  const { d, rv } = await trimmed({ ...pick, R9: r9, R16: r9 }, 0.027)
  const m = await margins(d, [null, -2.5, 2.5, -5, 5, -8, 8]), w = await margins(slowed(d, 1.5), [null, -2.5, 2.5, -8, 8])
  const c = await clip(d), p = await maxAt1pct(d), a = await harmonics(d, 1, 20000), b = await harmonics(d, 8, 20000)
  console.log('R9', r9, 'RV1', (rv / 1e4).toFixed(3), 'pm', m.pm.toFixed(0), 'gm', m.gm.toFixed(1), 'slow', w.pm.toFixed(0), w.gm.toFixed(1), 'clip', c.hi.toFixed(2), c.lo.toFixed(2), 'P1%', p.watts.toFixed(2), 'THD20k 1V', a.thd.toPrecision(2), '8V', b.thd.toPrecision(2))
}, 1800000)
