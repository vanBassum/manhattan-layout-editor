import { nominal, robust, log, type Cfg } from './bb'
import type { Parts } from './tr'
export const AX: Record<string, number[]> = {
  R3: [1500, 1000, 820, 680, 560, 470, 390, 330, 270, 220, 180, 150],
  R6: [1000, 680, 470, 330, 270, 220, 180, 150, 120, 100],
  R9: [150, 100, 82, 68, 56, 47, 39, 33],
  R18: [470, 390, 330, 270, 220, 180, 150, 120, 100, 82, 68],
  R4: [22000, 15000, 10000, 6800],
  C3: [8.2, 10, 12, 15, 18, 22, 27, 33, 39, 47, 56],
  C8: [0, 1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2],
  iq: [18, 25, 30, 40, 50, 60, 70, 80],
}
export const REQ = { pm: 55, gm: 10, cpm: 45, cgm: 6, peak: 0.5, off: 50 }
type Nom = Awaited<ReturnType<typeof nominal>>
const pen = (n: Nom) => Math.max(0, REQ.pm - n.pm) / 5 + Math.max(0, REQ.gm - n.gm) / 2 + Math.max(0, n.peak - REQ.peak) * 4 + Math.max(0, Math.abs(n.offset) - REQ.off) / 10
const ub = (n: Nom) => (pen(n) > 0 ? -pen(n) : Number.isFinite(n.bw) ? n.bw / 1e6 : 0)
const snapTo = (k: string, v: number) => AX[k].reduce((b, x) => (Math.abs(Math.log((x || 0.5) / (v || 0.5))) < Math.abs(Math.log((b || 0.5) / (v || 0.5))) ? x : b))
export async function climb(tag: string, start: Cfg, parts: Parts = {}, file = 'bb_opt.jsonl') {
  const cache = new Map<string, { n: Nom; score?: number; rob?: Awaited<ReturnType<typeof robust>> }>()
  const key = (c: Cfg) => JSON.stringify([c.R3, c.R6, c.R9, c.R18, c.R4, c.C3, c.C8, c.iq])
  const nom = async (c: Cfg) => { const k = key(c); if (!cache.has(k)) { try { cache.set(k, { n: await nominal(c, parts) }) } catch { cache.set(k, { n: { bw: 0, pm: -999, gm: -99, peak: 99, offset: 999 } as Nom }) } } return cache.get(k)! }
  const fullScore = async (c: Cfg) => {
    const e = await nom(c)
    if (e.score === undefined) {
      if (pen(e.n) > 0) e.score = ub(e.n) - 10
      else {
        e.rob = await robust(c, e.n.rv, parts)
        const v = Math.max(0, REQ.cpm - e.rob.cpm) / 5 + Math.max(0, REQ.cgm - e.rob.cgm) / 2
        e.score = v > 0 ? -v : ub(e.n)
      }
      log(file, { tag, ...e.n, score: e.score, rob: e.rob })
    }
    return e.score
  }
  let cur: Cfg = { ...start, tau8: 0 }
  for (const k of Object.keys(AX)) (cur as never as Record<string, number>)[k] = snapTo(k, (cur as never as Record<string, number>)[k])
  let best = await fullScore(cur)
  for (let it = 0; it < 40; it++) {
    const nb: Cfg[] = []
    for (const k of Object.keys(AX)) { const i = AX[k].indexOf((cur as never as Record<string, number>)[k]); for (const j of [i - 1, i + 1]) if (j >= 0 && j < AX[k].length) nb.push({ ...cur, [k]: AX[k][j] }) }
    // pairs that trade against each other: C3 with R18 and with R3
    for (const [a, b] of [['C3', 'R18'], ['C3', 'R3'], ['C8', 'C3']]) for (const da of [-1, 1]) for (const db of [-1, 1]) {
      const ia = AX[a].indexOf((cur as never as Record<string, number>)[a]) + da, ib = AX[b].indexOf((cur as never as Record<string, number>)[b]) + db
      if (ia >= 0 && ia < AX[a].length && ib >= 0 && ib < AX[b].length) nb.push({ ...cur, [a]: AX[a][ia], [b]: AX[b][ib] })
    }
    const ns = [] as { c: Cfg; u: number }[]
    for (const c of nb) ns.push({ c, u: ub((await nom(c)).n) })
    ns.sort((x, y) => y.u - x.u)
    let moved = false
    for (const { c, u } of ns) { if (u <= best + 1e-3) break; const s = await fullScore(c); if (s > best + 1e-3) { cur = c; best = s; moved = true; break } }
    log(file, { tag, it, best, cur, done: !moved })
    if (!moved) break
  }
  return { cur, best }
}
