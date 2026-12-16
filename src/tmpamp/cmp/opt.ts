import fs from 'node:fs'
import { design, dc, loopGain, harmonics, closedLoop, type Design } from './bench'
export const S = './scratchpad'
export type Cfg = Record<string, string>
/** The Audio project with values replaced (element name -> SPICE value); C8 '0' removes it. */
export function variant(cfg: Cfg, base = 'audio0'): Design {
  const d = design(`${S}/${base}.json`)
  const lines = [...d.lines]
  for (const [ref, v] of Object.entries(cfg)) {
    const i = lines.findIndex((l) => l.split(' ')[0] === ref)
    if (i < 0) throw new Error(`no ${ref}`)
    if (v === '0' && ref.startsWith('C')) { lines.splice(i, 1); continue }
    const p = lines[i].split(' '); p[p.length - 1] = v; lines[i] = p.join(' ')
  }
  const fb = d.fb.filter((r) => !(r === 'C8' && cfg.C8 === '0'))
  return { ...d, lines, fb }
}
/** RV1's lower part set so the output stage idles at `iq` A. */
export async function trimmed(cfg: Cfg, iq: number): Promise<{ d: Design; rv: number; iq: number }> {
  let lo = Math.log(200), hi = Math.log(10000), last = 0
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2
    const q = await dc(variant({ ...cfg, RV1_1: String(Math.exp(mid)) }))
    last = q.iq
    if (q.iq > iq) lo = mid; else hi = mid
  }
  const rv = Math.exp((lo + hi) / 2)
  return { d: variant({ ...cfg, RV1_1: String(rv) }), rv, iq: last }
}
export async function margins(d: Design, levels: (number | null)[]) {
  const ls = [] as Awaited<ReturnType<typeof loopGain>>[]
  for (const l of levels) ls.push(await loopGain(d, l))
  const pm = Math.min(...ls.map((l) => (Number.isFinite(l.pm) ? l.pm : -999)))
  const gm = Math.min(...ls.map((l) => (Number.isFinite(l.gm) ? l.gm : 99)))
  return { pm, gm, t20k: ls[0].t20k, t1k: ls[0].t1k, fu: ls[0].fu, ls }
}
export async function score(name: string, cfg: Cfg, opts: { iq?: number; thd?: boolean; levels?: (number | null)[]; base?: string } = {}) {
  const { d, rv, iq } = await trimmed(cfg, opts.iq ?? 0.02)
  const m = await margins(d, opts.levels ?? [null, -2.5, 2.5, -8, 8])
  const r: Record<string, unknown> = { name, cfg, rv, iq, pm: m.pm, gm: m.gm, t20k: m.t20k, t1k: m.t1k, fu: m.fu, per: m.ls.map((l) => [l.level, +l.pm.toFixed(1), +l.gm.toFixed(1)]) }
  if (opts.thd) {
    const cl = await closedLoop(d); r.bw = cl.hi; r.peak = cl.peak
    const a = await harmonics(d, 8, 20000), b = await harmonics(d, 8, 1000)
    r.thd20k = a.thd; r.h2_20k = a.h2; r.h3_20k = a.h3; r.thd1k = b.thd
  }
  console.log('OPT', JSON.stringify(r))
  fs.appendFileSync(`${S}/opt_log.jsonl`, JSON.stringify(r) + '\n')
  return r
}
