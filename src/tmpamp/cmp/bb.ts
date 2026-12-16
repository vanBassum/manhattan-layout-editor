// Temporary: joint optimisation of the Broadband amp (bb0 = live vreq5bb3). Not part of the app.
import fs from 'node:fs'
import { build, trim, S, type Parts, type Vals, type Scale } from './tr'
import { loopGain, closedLoop, dc, harmonics, square, type Design } from './bench'

export interface Cfg { R3: number; R6: number; R9: number; R18: number; R4: number; C3: number; tau8: number; iq: number; C8?: number }
const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2]
export const snap = (x: number) => { if (x <= 0) return 0; const e = Math.floor(Math.log10(x)); const m = x / 10 ** e; let b = E12[0]; for (const v of [...E12, 10]) if (Math.abs(Math.log(v / m)) < Math.abs(Math.log(b / m))) b = v; return +(b * 10 ** e).toPrecision(3) }
export const c8Of = (c: Cfg) => (c.C8 !== undefined ? c.C8 : c.tau8 > 0 ? snap(c.tau8 / c.R4 * 1e12) : 0)  // pF
export function vals(c: Cfg): Vals {
  const c8 = c8Of(c)
  return { R3: String(c.R3), R6: String(c.R6), R9: String(c.R9), R16: String(c.R9), R18: String(c.R18), R19: String(c.R18), R4: String(c.R4), R5: String(c.R4 / 10), C3: `${c.C3}p`, C8: c8 ? `${c8}p` : '0' }
}
export const LV = [null, -1, 1, -2.5, 2.5, -5, 5, -8, 8]
export async function margins(d: Design, levels = LV) {
  let pm = 999, gm = 999, pmAt = 0, gmAt = 0, fu = NaN
  const per: number[][] = []
  for (const l of levels) {
    const r = await loopGain(d, l)
    const p = Number.isFinite(r.pm) ? r.pm : -999, g = Number.isFinite(r.gm) ? r.gm : 99
    if (l === null) fu = r.fu
    per.push([r.level, +p.toFixed(1), +g.toFixed(1)])
    if (p < pm) { pm = p; pmAt = r.level } if (g < gm) { gm = g; gmAt = r.level }
  }
  return { pm, gm, pmAt, gmAt, fu, per }
}
/** 3 pF from every internal node to ground (layout). */
export function parasitic(d: Design, pf = 3): Design {
  const nodes = new Set<string>()
  for (const l of d.lines) if (/^[RCQ]/i.test(l)) for (const t of l.split(' ').slice(1, 4)) if (/^n\d+$/.test(t)) nodes.add(t)
  return { ...d, lines: [...d.lines, ...[...nodes].map((n) => `C_P${n} ${n} 0 ${pf}p`)] }
}
const SK: Scale = { Q9: { TF: 1.5, CJE: 1.5, CJC: 1.5 }, Q11: { TF: 1.5, CJE: 1.5, CJC: 1.5 }, Q8: { TF: 0.67, CJE: 0.67, CJC: 0.67 }, Q12: { TF: 0.67, CJE: 0.67, CJC: 0.67 } }
export function corners(parts: Parts, rv: number, v: Vals, scale: Scale = {}): Record<string, Design> {
  return {
    slow: build(parts, rv, 1.5, v, scale),
    fast: build(parts, rv, 0.67, v, scale),
    skew: build(parts, rv, 1, v, { ...scale, ...SK }),
    par: parasitic(build(parts, rv, 1, v, scale)),
  }
}
export async function nominal(c: Cfg, parts: Parts = {}) {
  const v = vals(c)
  const { rv, iq } = await trim(parts, c.iq / 1000, v)
  const d = build(parts, rv, 1, v)
  const o = await dc(d)
  const m = await margins(d)
  const cl = await closedLoop(d)
  return { cfg: c, c8: c8Of(c), rv, iq: iq * 1e3, offset: o.offset * 1e3, pm: m.pm, gm: m.gm, pmAt: m.pmAt, gmAt: m.gmAt, fu: m.fu, bw: cl.hi, peak: cl.peak, per: m.per }
}
export async function robust(c: Cfg, rv: number, parts: Parts = {}) {
  const out: Record<string, { pm: number; gm: number; pmAt: number; gmAt: number }> = {}
  for (const [k, d] of Object.entries(corners(parts, rv, vals(c)))) { const m = await margins(d); out[k] = { pm: m.pm, gm: m.gm, pmAt: m.pmAt, gmAt: m.gmAt } }
  return { corners: out, cpm: Math.min(...Object.values(out).map((x) => x.pm)), cgm: Math.min(...Object.values(out).map((x) => x.gm)) }
}
/** Largest output peak (V) at `hz` with THD <= 1 %. */
export async function maxHF(d: Design, hz: number, lo = 1, hi = 11.5) {
  for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; const r = await harmonics(d, mid, hz); if (r.thd <= 1) lo = mid; else hi = mid }
  return lo
}
export async function full(c: Cfg, rv: number, parts: Parts = {}) {
  const d = build(parts, rv, 1, vals(c))
  const strip = (x: Record<string, unknown>) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== 't' && k !== 'v'))
  const small = strip(await square(d, 0.5, 20e-9, 100000, 1e-9) as never)
  const big = strip(await square(d, 5, 20e-9, 100000, 1e-9) as never)
  const hf = { k100: await maxHF(d, 100e3), k300: await maxHF(d, 300e3), M1: await maxHF(d, 1e6) }
  const thd = { k1_8: (await harmonics(d, 8, 1000)).thd, k20_8: (await harmonics(d, 8, 20000)).thd }
  return { small, big, hf, thd }
}
export const log = (file: string, r: object) => fs.appendFileSync(`${S}/${file}`, JSON.stringify(r) + '\n')
