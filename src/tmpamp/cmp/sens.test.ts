import { it } from 'vitest'
import { design, loopGain, type Design } from './bench'
const S = './scratchpad'
/** Gives the parts `refs` their own copy of their model, with TF/CJC/CJE times `x` and IKF times `ik`. */
function own(d: Design, refs: string[], x: number, ik = 1): Design {
  const lines = [...d.lines]
  const done = new Set<string>()
  for (const ref of refs) {
    const i = lines.findIndex((l) => l.split(' ')[0] === ref)
    const p = lines[i].split(' '); const m = p[p.length - 1]; p[p.length - 1] = `${m}_X`; lines[i] = p.join(' ')
    if (done.has(m)) continue; done.add(m)
    const s = lines.findIndex((l) => new RegExp(`^\\.model\\s+${m}\\b`, 'i').test(l))
    const block: string[] = [lines[s].replace(new RegExp(`^(\\.model\\s+)${m}`, 'i'), `$1${m}_X`)]
    for (let k = s + 1; lines[k]?.startsWith('+'); k++) block.push(lines[k])
    const scaled = block.map((l) => l.replace(/\b(TF|CJC|CJE)=([\d.]+(?:E-?\d+)?)([pfn]?)/gi, (_, q, v, u) => `${q}=${(parseFloat(v) * x).toPrecision(3)}${u}`).replace(/\bIKF=([\d.]+(?:E-?\d+)?)/i, (_, v) => `IKF=${(parseFloat(v) * ik).toPrecision(3)}`))
    lines.push(...scaled)
  }
  return { ...d, lines }
}
it('sens', async () => {
  const base = design(`${S}/opt.json`)
  const cases: [string, Design][] = [
    ['basis', base],
    ['eindtrap Q8/Q12 x0.3', own(base, ['Q8', 'Q12'], 0.3)],
    ['drivers Q9/Q11 x0.3', own(base, ['Q9', 'Q11'], 0.3)],
    ['drivers Q9/Q11 IKF x10', own(base, ['Q9', 'Q11'], 1, 10)],
    ['VAS Q6 x0.3', own(base, ['Q6'], 0.3)],
    ['VAS-stroombron Q7+Q10 x0.3', own(base, ['Q7', 'Q10'], 0.3)],
    ['ingang Q1-Q4 x0.3', own(base, ['Q1', 'Q2', 'Q3', 'Q4'], 0.3)],
  ]
  for (const [name, d] of cases) {
    const r = [] as string[]
    for (const lv of [null, -2.5, 8]) { const l = await loopGain(d, lv); r.push(`${lv ?? 0}V: fu ${(l.fu / 1e6).toFixed(2)}M PM ${l.pm.toFixed(0)} GM ${l.gm.toFixed(1)}`) }
    console.log('SENS', name.padEnd(28), r.join(' | '))
  }
}, 1800000)
