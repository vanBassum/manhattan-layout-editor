// Temporary comparison test bench (not part of the app): one bench, three projects.
import fs from 'node:fs'
import { spiceCircuit } from '../../simulation/spiceNetlist'
import { runInEngine } from '../../simulation/spiceEngine'
import { definitions, TO92 } from '../base'
import type { Netlist } from '../../model/types'

type Cx = { real: number; img: number }
const re = (x: Cx | number) => (typeof x === 'number' ? x : x.real)
const cx = (x: Cx | number): Cx => (typeof x === 'number' ? { real: x, img: 0 } : x)
const div = (a: Cx, b: Cx): Cx => { const d = b.real * b.real + b.img * b.img; return { real: (a.real * b.real + a.img * b.img) / d, img: (a.img * b.real - a.real * b.img) / d } }
const mul = (a: Cx, b: Cx): Cx => ({ real: a.real * b.real - a.img * b.img, img: a.real * b.img + a.img * b.real })
const add = (a: Cx, b: Cx): Cx => ({ real: a.real + b.real, img: a.img + b.img })
const abs = (a: Cx) => Math.hypot(a.real, a.img)
const db = (a: Cx) => 20 * Math.log10(abs(a))
const deg = (a: Cx) => (Math.atan2(a.img, a.real) * 180) / Math.PI

const TO126 = 'TO-126-3_L7.6-W2.7-P2.30-L'
const OPTS = process.env.TIGHT ? '.options reltol=1e-6 abstol=1e-14 vntol=1e-9 itl4=200' : '.options reltol=1e-5 abstol=1e-13 vntol=1e-8 itl4=100'

export interface Design { lines: string[]; n: (net: string) => string; vin: string; vout: string; fb: string[] }

/** The project's schematic as a SPICE deck: ±12 V, its own trimmer setting and models, no input source. */
export function design(file: string): Design {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'))
  const parts = j.schematic.parts as { ref: string; value: string; pins: { pin: string; net: string }[] }[]
  const sim = j.simulation.simulation
  const footprint = (ref: string, value: string) => (ref.startsWith('Q') ? (value.startsWith('BD') ? TO126 : TO92) : ref.startsWith('D') ? TO92 : ref.startsWith('RV') ? 'RES-ADJ-TH_3296W' : ref.startsWith('C') ? 'CAP-TH_L5.5-W2.5-P5.00' : 'R_AXIAL-0.4')
  const netlist: Netlist = {
    components: parts.map((p) => ({
      ref: p.ref, value: p.value, footprint: footprint(p.ref, p.value),
      pins: p.pins.map((q) => ({ number: q.pin, net: q.net })),
      ...(p.ref === 'D1' ? { definition: 'lm385' } : {}),
    })) as never,
    nets: [],
  }
  netlist.nets = [...new Set(netlist.components.flatMap((x) => x.pins.map((q) => q.net)).filter(Boolean))]
  const models = { ...sim.models }
  const d1 = parts.find((p) => p.ref === 'D1')!
  const circuit = spiceCircuit(netlist, definitions, {
    sources: [{ net: 'V+', shape: 'dc', volts: 12 }, { net: 'V-', shape: 'dc', volts: -12 }, { net: 'VIN', shape: 'dc', volts: 0 }] as never,
    models, trimmers: sim.trimmers,
  } as never)
  void d1
  const n = (net: string) => circuit.nodes.get(net) ?? net
  const vin = n('VIN'), vout = n('VOUT')
  const lines = circuit.lines.flatMap((l) => l.split('\n')).filter((l) => !l.startsWith(`V_${vin} `))
  // Everything from VOUT into the feedback network (R4, and the lead capacitor C8 where there is one).
  const fb = parts.filter((p) => (p.ref === 'R4' || p.ref === 'C8') && p.pins.some((q) => q.net === 'VOUT')).map((p) => p.ref)
  return { lines, n, vin, vout, fb }
}

const el = (d: Design, ref: string) => d.lines.findIndex((l) => l.split(' ')[0].toUpperCase() === `${ref[0]}_${ref}`.toUpperCase() || l.split(' ')[0].toUpperCase() === ref.toUpperCase())
function withLines(d: Design, edit: (lines: string[]) => void): string[] { const l = [...d.lines]; edit(l); return l }
/** Moves the feedback network's VOUT end to node `to`. */
function breakFeedback(d: Design, lines: string[], to: string) {
  for (const ref of d.fb) {
    const i = lines.findIndex((l) => l.split(' ')[0].toUpperCase().endsWith(ref.toUpperCase()) && /^[RC]/i.test(l))
    if (i < 0) throw new Error(`no ${ref} in ${lines.join('\n')}`)
    const p = lines[i].split(' ')
    if (p[1] === d.vout) p[1] = to; else if (p[2] === d.vout) p[2] = to; else throw new Error(`${ref} not on vout`)
    lines[i] = p.join(' ')
  }
}
void el; void withLines
const run = async (lines: string[], extra: string[]) => runInEngine([...lines, OPTS, ...extra, '.end'].join('\n'))
const vec = (r: { vectors: { name: string; values: unknown[] }[] }, name: string) => {
  const v = r.vectors.find((x) => x.name.toLowerCase() === name.toLowerCase())
  if (!v) throw new Error(`no vector ${name}; have ${r.vectors.map((x) => x.name).join(',')}`)
  return v.values
}

// ---------- DC ----------
export async function dc(d: Design) {
  const r = await run(d.lines, [`V_IN ${d.vin} 0 DC 0`, '.op'])
  const v = (net: string) => re((vec(r, `v(${d.n(net)})`) as number[])[0])
  const vo = v('VOUT')
  const up = (v('Q8.2') - vo) / 0.5, down = (vo - v('Q12.2')) / 0.5
  const isup = -re((vec(r, `i(v_${d.n("V+")})`) as number[])[0])
  return { offset: vo, iq: (up + down) / 2, iqUp: up, iqDown: down, supply: isup }
}

// ---------- closed loop AC, Zin, Zout ----------
export async function closedLoop(d: Design) {
  const r = await run(d.lines, [`V_IN ${d.vin} 0 DC 0 AC 1`, '.ac dec 100 0.1 100meg'])
  const f = (vec(r, 'frequency') as Cx[]).map(re)
  const vo = (vec(r, `v(${d.vout})`) as Cx[]).map(cx)
  const iin = (vec(r, 'i(v_in)') as Cx[]).map(cx)
  const mag = vo.map(db)
  const at = (hz: number) => f.findIndex((x) => x >= hz * 0.9999)
  const i1k = at(1000)
  const g = mag[i1k]
  let hi = NaN, lo = NaN, peak = -Infinity, peakHz = NaN
  for (let i = i1k; i < f.length; i++) {
    if (mag[i] - g > peak) { peak = mag[i] - g; peakHz = f[i] }
    if (isNaN(hi) && mag[i] < g - 3) hi = interp(f, mag, i, g - 3)
  }
  for (let i = i1k; i > 0; i--) if (mag[i - 1] < g - 3) { lo = interp(f, mag, i, g - 3, -1); break }
  const zin = (hz: number) => { const i = at(hz); return abs(div({ real: 1, img: 0 }, { real: -iin[i].real, img: -iin[i].img })) }
  return { gainDb: g, hi, lo, peak, peakHz, zin1k: zin(1000), zin20k: zin(20000) }
}
/** Log-interpolated frequency where `mag` crosses `level` between i-1 (or i+1) and i. */
function interp(f: number[], mag: number[], i: number, level: number, dir = 1) {
  const j = i - dir
  const x = (mag[j] - level) / (mag[j] - mag[i])
  return Math.exp(Math.log(f[j]) + (Math.log(f[i]) - Math.log(f[j])) * x)
}

export async function outputImpedance(d: Design) {
  const r = await run(d.lines, [`V_IN ${d.vin} 0 DC 0 AC 0`, `I_Z 0 ${d.vout} DC 0 AC 1`, '.ac dec 20 10 10meg'])
  const f = (vec(r, 'frequency') as Cx[]).map(re)
  const vo = (vec(r, `v(${d.vout})`) as Cx[]).map(cx)
  const z = (hz: number) => { const i = f.findIndex((x) => x >= hz * 0.9999); const y = add(div({ real: 1, img: 0 }, vo[i]), { real: -1 / 8, img: 0 }); return abs(div({ real: 1, img: 0 }, y)) }
  return { z1k: z(1000), z20k: z(20000), z100: z(100) }
}

// ---------- noise ----------
export async function noise(d: Design) {
  const r = await run(d.lines, [`V_IN ${d.vin} 0 DC 0 AC 1`, `.noise v(${d.vout}) V_IN dec 50 20 20k`])
  const names = r.vectors.map((v) => v.name)
  const fv = r.vectors.find((v) => v.name.toLowerCase() === 'frequency')
  const sp = r.vectors.find((v) => v.name.toLowerCase() === 'onoise_spectrum')
  if (!fv || !sp) return { names }
  const f = (fv.values as (Cx | number)[]).map(re), s = (sp.values as (Cx | number)[]).map(re)
  let p = 0
  for (let i = 1; i < f.length; i++) p += ((s[i] ** 2 + s[i - 1] ** 2) / 2) * (f[i] - f[i - 1])
  const i1k = f.findIndex((x) => x >= 999)
  return { rms: Math.sqrt(p), density1k: s[i1k] }
}

// ---------- Middlebrook double injection ----------
export interface LoopResult { level: number; vout: number; t1k: number; t20k: number; fu: number; pm: number; gm: number; f180: number; tv1k?: number; ti1k?: number }

export async function loopGain(d: Design, level: number | null): Promise<LoopResult> {
  let lines = [...d.lines]
  const inj = [`V_IN ${d.vin} 0 DC 0`]
  if (level !== null) {
    // Hold the output at `level` volts: C2 shorted (gain 11 at DC), input base forced.
    const c2 = lines.findIndex((l) => /^C2 /i.test(l))
    const p2 = lines[c2].split(' ')
    lines[c2] = `V_C2 ${p2[1] === '0' ? p2[2] : p2[1]} 0 DC 0`
    const r1 = lines.findIndex((l) => /^R1 /i.test(l))
    const p1 = lines[r1].split(' ')
    lines[r1] = `V_B ${p1[1] === '0' ? p1[2] : p1[1]} 0 DC ${level / 11}`
  }
  lines = [...lines]
  breakFeedback(d, lines, 'fbtop')
  const sweep = '.ac dec 100 100 300meg'
  const rv = await run(lines, [...inj, `V_T fbtop ${d.vout} DC 0 AC 1`, `I_T 0 ${d.vout} DC 0 AC 0`, sweep])
  const ri = await run(lines, [...inj, `V_T fbtop ${d.vout} DC 0 AC 0`, `I_T 0 ${d.vout} DC 0 AC 1`, sweep])
  const op = await run(lines, [...inj, `V_T fbtop ${d.vout} DC 0`, '.op'])
  const vout = re((vec(op, `v(${d.vout})`) as number[])[0])
  const f = (vec(rv, 'frequency') as Cx[]).map(re)
  const va = (vec(rv, `v(${d.vout})`) as Cx[]).map(cx), vb = (vec(rv, 'v(fbtop)') as Cx[]).map(cx)
  const it = (vec(ri, 'i(v_t)') as Cx[]).map(cx)
  const one = { real: 1, img: 0 }
  const T = f.map((_, i) => {
    const tv = div(va[i], vb[i]); tv.real = -tv.real; tv.img = -tv.img
    const ib = { real: -it[i].real, img: -it[i].img }
    const ti = div(add(one, it[i]), ib)
    const num = add(mul(tv, ti), { real: -1, img: 0 })
    const den = add(add(tv, ti), { real: 2, img: 0 })
    return { t: div(num, den), tv, ti }
  })
  const mag = T.map((x) => db(x.t))
  const ph: number[] = []
  T.forEach((x, i) => { let p = deg(x.t); if (i > 0) { while (p - ph[i - 1] > 180) p -= 360; while (p - ph[i - 1] < -180) p += 360 } ph.push(p) })
  const lin = (a: number[], i: number, x: number) => a[i - 1] + (a[i] - a[i - 1]) * x
  let fu = NaN, pm = NaN, gm = NaN, f180 = NaN
  for (let i = 1; i < f.length; i++) {
    if (isNaN(fu) && mag[i - 1] > 0 && mag[i] <= 0) { const x = mag[i - 1] / (mag[i - 1] - mag[i]); fu = Math.exp(lin(f.map(Math.log), i, x)); pm = 180 + lin(ph, i, x) }
    if (isNaN(f180) && ph[i - 1] > -180 && ph[i] <= -180) { const x = (ph[i - 1] + 180) / (ph[i - 1] - ph[i]); f180 = Math.exp(lin(f.map(Math.log), i, x)); gm = -lin(mag, i, x) }
  }
  const at = (hz: number) => f.findIndex((x) => x >= hz * 0.9999)
  return { level: level ?? 0, vout, t1k: mag[at(1000)], t20k: mag[at(20000)], fu, pm, gm, f180, tv1k: db(T[at(1000)].tv), ti1k: db(T[at(1000)].ti) }
}

// ---------- transient ----------
async function tran(d: Design, source: string, stop: number, step: number, start = 0, extra: string[] = []) {
  const r = await run(d.lines, [`V_IN ${d.vin} ${extra.length ? 'vin_x' : '0'} ${source}`, ...extra, `.tran ${step} ${stop} ${start} ${step}`])
  return { t: vec(r, 'time') as number[], v: vec(r, `v(${d.vout})`) as number[] }
}

/** Harmonics of VOUT for a sine of `outPeak` volts (input outPeak/11) at `hz`. */
export async function harmonics(d: Design, outPeak: number, hz: number) {
  const periods = hz >= 10000 ? 20 : 6, use = hz >= 10000 ? 10 : 3
  const { t, v } = await tran(d, `DC 0 SIN(0 ${outPeak / 11} ${hz})`, periods / hz, 1 / hz / 2000, (periods - use - 0.1) / hz)
  const t0 = (periods - use) / hz, span = use / hz, N = 4096 * use
  const ys: number[] = []
  let j = 0
  for (let s = 0; s < N; s++) {
    const tt = t0 + (s * span) / N
    while (j < t.length - 2 && t[j + 1] < tt) j++
    ys.push(v[j] + ((v[j + 1] - v[j]) * (tt - t[j])) / (t[j + 1] - t[j]))
  }
  // remove the start-up drift of the coupling capacitors: a straight line through the means of whole periods
  const per = N / use, pm = Array.from({ length: use }, (_, k) => ys.slice(k * per, (k + 1) * per).reduce((a, b) => a + b, 0) / per)
  const b = use > 1 ? (pm[use - 1] - pm[0]) / ((use - 1) * per) : 0
  const xm = (N - 1) / 2, ym = pm.reduce((a, c) => a + c, 0) / use
  const y2 = ys.map((y, s) => y - ym - b * (s - xm))
  const harm = (h: number) => { let a = 0, c = 0; for (let s = 0; s < N; s++) { const w = (2 * Math.PI * h * use * s) / N; a += y2[s] * Math.cos(w); c += y2[s] * Math.sin(w) } return (2 * Math.hypot(a, c)) / N }
  const h = Array.from({ length: 11 }, (_, k) => (k < 1 ? 0 : harm(k)))
  let sum = 0
  for (let k = 2; k <= 10; k++) sum += h[k] ** 2
  return { peak: h[1], thd: (100 * Math.sqrt(sum)) / h[1], h2: (100 * h[2]) / h[1], h3: (100 * h[3]) / h[1], max: Math.max(...ys), min: Math.min(...ys) }
}

/** Output swing with a 1 kHz sine that would ask for ±`target` V. */
export async function clip(d: Design, target = 14) {
  const { v, t } = await tran(d, `DC 0 SIN(0 ${target / 11} 1000)`, 5e-3, 2e-7)
  let hi = -Infinity, lo = Infinity
  for (let i = 0; i < t.length; i++) if (t[i] > 3e-3) { hi = Math.max(hi, v[i]); lo = Math.min(lo, v[i]) }
  return { hi, lo }
}

/** Highest output peak at 1 kHz with THD ≤ 1 %. */
export async function maxAt1pct(d: Design, lo = 6, hi = 13) {
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) / 2
    const r = await harmonics(d, mid, 1000)
    if (r.thd > 1) hi = mid; else lo = mid
  }
  const r = await harmonics(d, lo, 1000)
  return { peak: r.peak, thd: r.thd, watts: r.peak ** 2 / 16 }
}

/** Square wave of ±outAmp/11 at the input, `edge` s edges, `hz`. Edges and step response of VOUT. */
export async function square(d: Design, outAmp: number, edge: number, hz: number, step: number, inAmp?: number, legacy = false) {
  const a = inAmp ?? outAmp / 11, T = 1 / hz
  const src = `DC 0 PULSE(${-a} ${a} ${T / 4} ${edge} ${edge} ${T / 2 - edge} ${T})`
  // Not legacy: a second source in series adds +a until the first edge, so the input starts at its mean, 0 V.
  const extra = legacy ? [] : [`V_IN2 vin_x 0 DC 0 PULSE(${a} 0 ${T / 4} ${edge} ${edge} ${10 * T} ${20 * T})`]
  const { t, v } = await tran(d, src, 3 * T, step, 1.2 * T, extra)
  const tr = 1.25 * T + edge / 2, tf = 1.75 * T + edge / 2 // input edge midpoints (rising, falling)
  const mean = (a: number, b: number) => { let s = 0, n = 0; for (let i = 0; i < t.length; i++) if (t[i] > a && t[i] < b) { s += v[i]; n++ } return s / n }
  const high = mean(tf - 0.12 * T, tf - 0.02 * T), low = mean(tr - 0.12 * T, tr - 0.02 * T), low2 = mean(2.25 * T - 0.12 * T, 2.25 * T - 0.02 * T)
  const edgeStats = (t0: number, from: number, to: number) => {
    const sgn = Math.sign(to - from), span = to - from
    let ext = -Infinity, t20 = NaN, t80 = NaN, t10 = NaN, t90 = NaN, maxd = 0, settle = t0
    const idx: number[] = []
    for (let i = 0; i < t.length; i++) if (t[i] >= t0 && t[i] < t0 + 0.45 * T) idx.push(i)
    for (const i of idx) {
      const y = (v[i] - from) / span
      ext = Math.max(ext, y)
      if (isNaN(t10) && y > 0.1) t10 = t[i]
      if (isNaN(t20) && y > 0.2) t20 = t[i]
      if (isNaN(t80) && y > 0.8) t80 = t[i]
      if (isNaN(t90) && y > 0.9) t90 = t[i]
      if (Math.abs(y - 1) > 0.01) settle = t[i]
    }
    // peak dV/dt over a 10 ns window (no single-step spikes)
    for (let a = 0, b = 0; a < idx.length; a++) {
      while (b < idx.length - 1 && t[idx[b]] - t[idx[a]] < 10e-9) b++
      if (t[idx[b]] - t[idx[a]] >= 10e-9) maxd = Math.max(maxd, (sgn * (v[idx[b]] - v[idx[a]])) / (t[idx[b]] - t[idx[a]]))
    }
    let pp = 0
    for (let k = 1; k < idx.length; k++) { const i = idx[k]; pp = Math.max(pp, (sgn * (v[i] - v[i - 1])) / (t[i] - t[i - 1])) }
    return { sr2080: (0.6 * Math.abs(span)) / (t80 - t20) / 1e6, sr1090: (0.8 * Math.abs(span)) / (t90 - t10) / 1e6, peak10ns: maxd / 1e6, peakPointToPoint: pp / 1e6, overshoot: 100 * (ext - 1), settle: (settle - t0) * 1e6 }
  }
  return { high, low, rise: edgeStats(tr, low, high), fall: edgeStats(tf, high, low2), t, v }
}
