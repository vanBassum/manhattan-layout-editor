import { netlist, definitions, models } from './base'
import { spiceCircuit } from '../simulation/spiceNetlist'
import { runInEngine } from '../simulation/spiceEngine'

// Temporary amplifier test bench (not part of the app).

export interface Kit {
  n(net: string): string
  set(el: string, value: string): void
  add(...l: string[]): void
  replace(el: string, line: string): void
  remove(el: string): void
  get(el: string): string
  lines: string[]
}

export type Mod = (k: Kit) => void

function baseLines(): { lines: string[]; nodes: Map<string, string> } {
  const circuit = spiceCircuit(netlist, definitions, {
    sources: [{ net: 'V+', shape: 'dc', volts: 12 }, { net: 'V-', shape: 'dc', volts: -12 }, { net: 'VIN', shape: 'sine', volts: 0.5, hertz: 1000 } as never],
    models,
    trimmers: { RV1: 0.8 },
  })
  return { lines: circuit.lines.flatMap((l) => l.split('\n')).filter((l) => !l.startsWith('V_vin')), nodes: circuit.nodes }
}

export const kitFor = (mod: Mod) => kit(mod)
function kit(mod: Mod): Kit {
  const { lines, nodes } = baseLines()
  // R4's top goes through a 0 V source so the loop can be broken there.
  const k: Kit = {
    lines,
    n: (net) => (net === 'FB' ? 'fbtop' : nodes.get(net) ?? net),
    get: (el) => lines.find((l) => l.split(' ')[0] === el)!,
    set: (el, value) => {
      const i = lines.findIndex((l) => l.split(' ')[0] === el)
      if (i < 0) throw new Error(`no ${el}`)
      const parts = lines[i].split(' ')
      parts[parts.length - 1] = value
      lines[i] = parts.join(' ')
    },
    add: (...l) => lines.push(...l),
    replace: (el, line) => {
      const i = lines.findIndex((l) => l.split(' ')[0] === el)
      if (i < 0) throw new Error(`no ${el}`)
      lines[i] = line
    },
    remove: (el) => {
      const i = lines.findIndex((l) => l.split(' ')[0] === el)
      if (i < 0) throw new Error(`no ${el}`)
      lines.splice(i, 1)
    },
  }
  k.replace('R4', `R4 fbtop ${k.n('Q4.2')} ${k.get('R4').split(' ')[3]}`)
  mod(k)
  return k
}

const deck = (k: Kit, extra: string[]) => [...k.lines, ...extra, '.end'].join('\n')
const vec = (vectors: { name: string; values: unknown[] }[], name: string) => {
  const v = vectors.find((x) => x.name.toLowerCase() === name.toLowerCase())
  if (!v) throw new Error(`no vector ${name}; have ${vectors.map((x) => x.name).slice(0, 20).join(',')}`)
  return v.values
}
type Cx = { real: number; img: number }
const div = (a: Cx, b: Cx): Cx => {
  const d = b.real * b.real + b.img * b.img
  return { real: (a.real * b.real + a.img * b.img) / d, img: (a.img * b.real - a.real * b.img) / d }
}

export interface Loop { level: number; fc: number; pm: number; gm: number; t20k: number }

/** Loop gain with the output held at `level` volts DC (C2 shorted, input base forced). */
export async function loopGain(mod: Mod, level: number): Promise<Loop> {
  const k = kit(mod)
  const gain = 11
  k.replace('C2', `V_C2 ${k.n('C2.1')} 0 DC 0`)
  k.replace('R1', `V_B ${k.n('C1.2')} 0 DC ${level / gain}`)
  k.add(`V_T fbtop ${k.n('VOUT')} DC 0 AC 1`, `V_vin ${k.n('VIN')} 0 DC 0`)
  const run = await runInEngine(deck(k, ['.ac dec 60 1k 300meg']))
  const f = vec(run.vectors, 'frequency') as Cx[]
  const vo = vec(run.vectors, `v(${k.n('VOUT')})`) as Cx[]
  const vf = vec(run.vectors, 'v(fbtop)') as Cx[]
  const freq = f.map((x) => (typeof x === 'number' ? x : x.real))
  const T = vo.map((v, i) => { const t = div(v, vf[i]); return { real: -t.real, img: -t.img } })
  const mag = T.map((t) => 20 * Math.log10(Math.hypot(t.real, t.img)))
  const ph: number[] = []
  T.forEach((t, i) => {
    let p = (Math.atan2(t.img, t.real) * 180) / Math.PI
    if (i > 0) { while (p - ph[i - 1] > 180) p -= 360; while (p - ph[i - 1] < -180) p += 360 }
    ph.push(p)
  })
  const at = (arr: number[], i: number, x: number) => arr[i - 1] + (arr[i] - arr[i - 1]) * x
  let fc = NaN, pm = NaN, gm = NaN, t20k = NaN
  for (let i = 1; i < freq.length; i++) {
    if (isNaN(fc) && mag[i - 1] > 0 && mag[i] <= 0) {
      const x = mag[i - 1] / (mag[i - 1] - mag[i])
      fc = Math.exp(at(freq.map(Math.log), i, x))
      pm = 180 + at(ph, i, x)
    }
    if (isNaN(gm) && ph[i - 1] > -180 && ph[i] <= -180) {
      const x = (ph[i - 1] + 180) / (ph[i - 1] - ph[i])
      gm = -at(mag, i, x)
    }
    if (isNaN(t20k) && freq[i] >= 20000) t20k = mag[i]
  }
  return { level, fc, pm, gm, t20k }
}

export async function closedLoop(mod: Mod): Promise<{ bw: number; peak: number; g1k: number }> {
  const k = kit(mod)
  k.add(`V_T fbtop ${k.n('VOUT')} DC 0`, `V_vin ${k.n('VIN')} 0 DC 0 AC 1`)
  const run = await runInEngine(deck(k, ['.ac dec 60 10 300meg']))
  const freq = (vec(run.vectors, 'frequency') as Cx[]).map((x) => (typeof x === 'number' ? x : x.real))
  const vo = vec(run.vectors, `v(${k.n('VOUT')})`) as Cx[]
  const mag = vo.map((v) => 20 * Math.log10(Math.hypot(v.real, v.img)))
  const i1k = freq.findIndex((x) => x >= 1000)
  const g1k = mag[i1k]
  let bw = NaN, peak = -Infinity
  for (let i = i1k; i < freq.length; i++) {
    peak = Math.max(peak, mag[i] - g1k)
    if (isNaN(bw) && mag[i] < g1k - 3) bw = freq[i]
  }
  return { bw, peak, g1k }
}

async function tran(mod: Mod, source: string, stop: number, step: number) {
  const k = kit(mod)
  k.add(`V_T fbtop ${k.n('VOUT')} DC 0`, `V_vin ${k.n('VIN')} 0 ${source}`)
  const run = await runInEngine(deck(k, [`.tran ${step} ${stop} 0 ${step}`]))
  const t = vec(run.vectors, 'time') as number[]
  const v = vec(run.vectors, `v(${k.n('VOUT')})`) as number[]
  return { t, v, warnings: run.warnings }
}

const pulse = (a: number, edge: number, period: number) => `PULSE(${-a} ${a} ${period / 4} ${edge} ${edge} ${period / 2 - edge} ${period})`

/** Square wave, 2 kHz; rising edge at 0.5 ms, falling at 0.75 ms. Overshoot %, slew V/us, ringing Vpp in both flat halves. */
export async function step(mod: Mod, amp: number, edge: number) {
  const period = 0.5e-3
  const { t, v } = await tran(mod, `DC 0 ${pulse(amp, edge, period)}`, 1e-3, edge >= 1e-6 ? 2e-8 : 5e-9)
  // edges: rising at period/4 + n*period. Use the one at 0.625 ms, falling at 0.875 ms.
  const tr = 0.625e-3, tf = 0.875e-3
  const win = (a: number, b: number) => { let lo = Infinity, hi = -Infinity, s = 0, n = 0; for (let i = 0; i < t.length; i++) if (t[i] > a && t[i] < b) { lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]); s += v[i]; n++ } return { lo, hi, mean: s / n } }
  const high = win(tr + 0.15e-3, tf - 0.01e-3)
  const low = win(tr - 0.1e-3, tr - 0.01e-3)
  const after = win(tr, tr + 0.1e-3)
  const overshoot = (100 * (after.hi - high.mean)) / (high.mean - low.mean)
  // slew: 20..80% of the rising step
  const lv = low.mean + 0.2 * (high.mean - low.mean), hv = low.mean + 0.8 * (high.mean - low.mean)
  let t20 = NaN, t80 = NaN
  for (let i = 0; i < t.length; i++) if (t[i] > tr) { if (isNaN(t20) && v[i] > lv) t20 = t[i]; if (isNaN(t80) && v[i] > hv) { t80 = t[i]; break } }
  const slew = (hv - lv) / (t80 - t20) / 1e6
  const ringHigh = win(tr + 0.05e-3, tf - 0.01e-3), ringLow = win(tf + 0.05e-3, tf + 0.24e-3)
  return { overshoot, slew, rise: (t80 - t20) * 1e6, ringHigh: ringHigh.hi - ringHigh.lo, ringLow: ringLow.hi - ringLow.lo, top: high.mean, bottom: low.mean }
}

/** THD (%) of VOUT for a sine of `amp` volts at `hz`. */
export async function thd(mod: Mod, amp: number, hz: number, periods = 8, use = 3) {
  const step = 1 / hz / 4000
  const { t, v } = await tran(mod, `DC 0 SIN(0 ${amp} ${hz})`, periods / hz, step)
  const t0 = (periods - use) / hz, span = use / hz, N = 8192 * use
  const ys: number[] = []
  let j = 0
  for (let s = 0; s < N; s++) {
    const tt = t0 + (s * span) / N
    while (j < t.length - 2 && t[j + 1] < tt) j++
    ys.push(v[j] + ((v[j + 1] - v[j]) * (tt - t[j])) / (t[j + 1] - t[j]))
  }
  const harm = (h: number) => { let re = 0, im = 0; for (let s = 0; s < N; s++) { const a = (2 * Math.PI * h * use * s) / N; re += ys[s] * Math.cos(a); im += ys[s] * Math.sin(a) } return (2 * Math.hypot(re, im)) / N }
  const h1 = harm(1)
  let sum = 0
  for (let h = 2; h <= 9; h++) sum += harm(h) ** 2
  return { thd: (100 * Math.sqrt(sum)) / h1, peak: h1 }
}

export async function quiescent(mod: Mod) {
  const k = kit(mod)
  k.add(`V_T fbtop ${k.n('VOUT')} DC 0`, `V_vin ${k.n('VIN')} 0 DC 0`)
  const run = await runInEngine(deck(k, ['.op']))
  const vo = (vec(run.vectors, `v(${k.n('VOUT')})`) as number[])[0]
  const v = (net: string) => (vec(run.vectors, `v(${k.n(net)})`) as number[])[0]
  const up = (v('Q8.2') - vo) / 0.5, down = (vo - v('Q12.2')) / 0.5
  return { offset: vo, iq: ((up + down) / 2) * 1000 }
}

/** Sets RV1's lower half so the output stage idles at `iq` mA. */
export async function trim(mod: Mod, iq: number): Promise<Mod> {
  let lo = Math.log(1000), hi = Math.log(60000)
  const at = (r: number): Mod => (k) => { mod(k); k.set('RV1_1', String(r)) }
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2
    const q = await quiescent(at(Math.exp(mid)))
    if (q.iq > iq) lo = mid; else hi = mid
  }
  return at(Math.exp((lo + hi) / 2))
}

export async function evaluate(name: string, raw: Mod, opts: { thd?: boolean; iq?: number } = {}) {
  const t0 = performance.now()
  const mod = await trim(raw, opts.iq ?? 15)
  const q = await quiescent(mod)
  const loops: Loop[] = []
  for (const level of [0, 5.5, -5.5, 8, -8]) loops.push(await loopGain(mod, level))
  const cl = await closedLoop(mod)
  const small = await step(mod, 0.05, 1e-7)
  const big = await step(mod, 0.7, 1e-7)
  const worst = loops.reduce((a, b) => (b.pm < a.pm ? b : a))
  const f = (x: number, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : String(x))
  let line = `RES ${name.padEnd(28)} Iq ${f(q.iq, 0)}mA off ${f(q.offset * 1000, 0)}mV | fc ${loops.map((l) => f(l.fc / 1e6, 2)).join('/')}MHz PM ${loops.map((l) => f(l.pm, 0)).join('/')} (min ${f(worst.pm, 0)}@${worst.level}) GM ${loops.map((l) => f(l.gm, 0)).join('/')}dB T20k ${f(loops[0].t20k, 0)}dB | BW ${f(cl.bw / 1e3, 0)}k pk ${f(cl.peak, 1)}dB | ss-os ${f(small.overshoot, 1)}% ls-os ${f(big.overshoot, 1)}% SR ${f(big.slew, 1)}V/us ring ${f(big.ringHigh, 3)}/${f(big.ringLow, 3)}`
  if (opts.thd) {
    const a = await thd(mod, 0.64, 1000, 4, 2)
    const b = await thd(mod, 0.64, 20000)
    line += ` | THD1k ${a.thd.toFixed(4)}% THD20k ${b.thd.toFixed(4)}%`
  }
  line += ` (${((performance.now() - t0) / 1000).toFixed(0)}s)`
  console.log(line)
}

/** Phase/gain of each block of the loop at `level` volts out, at a few frequencies. */
export async function blocks(mod: Mod, level: number, extraNodes: string[] = []) {
  const k = kit(mod)
  k.replace('C2', `V_C2 ${k.n('C2.1')} 0 DC 0`)
  k.replace('R1', `V_B ${k.n('C1.2')} 0 DC ${level / 11}`)
  k.add(`V_T fbtop ${k.n('VOUT')} DC 0 AC 1`, `V_vin ${k.n('VIN')} 0 DC 0`)
  const run = await runInEngine(deck(k, ['.ac dec 3 100k 10meg']))
  const freq = (vec(run.vectors, 'frequency') as Cx[]).map((x) => (typeof x === 'number' ? x : x.real))
  const V = (net: string) => vec(run.vectors, `v(${k.n(net)})`) as Cx[]
  const pairs: [string, string, string][] = [
    ['fbnet', 'FB', 'Q4.2'],
    ['inp->VASin', 'Q4.2', 'C3.1'],
    ['VASin->VASout', 'C3.1', 'C3.2'],
    ['VASout->Q9b', 'C3.2', 'Q9.2'],
    ['Q9b->out', 'Q9.2', 'VOUT'],
    ['Q7c->Q11b', 'Q7.1', 'Q11.2'],
    ['Q11b->out', 'Q11.2', 'VOUT'],
    ...extraNodes.map((x) => x.split('>') as [string, string]).map(([a, b]) => [`${a}->${b}`, a, b] as [string, string, string]),
  ]
  for (const [name, a, b] of pairs) {
    const va = V(a), vb = V(b)
    const row = freq.map((f, i) => { const r = div(vb[i], va[i]); return `${(f / 1e6).toFixed(2)}M:${(20 * Math.log10(Math.hypot(r.real, r.img))).toFixed(1)}dB/${((Math.atan2(r.img, r.real) * 180) / Math.PI).toFixed(0)}°` })
    console.log(`BLK ${level} ${name.padEnd(14)} ${row.join('  ')}`)
  }
}
