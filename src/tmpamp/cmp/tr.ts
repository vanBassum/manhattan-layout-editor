// Temporary: Q9/Q11 and Q6 alternatives on the Broadband amp (bb0). Not part of the app.
import fs from 'node:fs'
import { design, dc, loopGain, harmonics, closedLoop, square, type Design } from './bench'
import { runInEngine } from '../../simulation/spiceEngine'
export const S = './scratchpad'

export const MODELS: Record<string, string> = {
  // Fairchild, from KiCad-Spice-Library BJT.lib (no Cordell 2N2222A exists)
  '2N2222A': '.model 2N2222A NPN(Is=14.34f Xti=3 Eg=1.11 Vaf=74.03 Bf=255.9 Ne=1.307 Ise=14.34f Ikf=.2847 Xtb=1.5 Br=6.092 Nc=2 Isc=0 Ikr=0 Rc=1 Cjc=7.306p Mjc=.3416 Vjc=.75 Fc=.5 Cje=22.01p Mje=.377 Vje=.75 Tr=46.91n Tf=411.1p Itf=.6 Vtf=1.7 Xtf=3 Rb=10)',
  // Cordell, measured (BJT.lib, CA022411 / CA031011 / CA031111)
  '2N3906': '.model 2N3906 PNP(IS=10f BF=180 VAF=40 IKF=0.6 ISE=30f NE=1.5 NF=1 RB=33 RC=1 RE=0.1 CJE=12p MJE=0.7 VJE=1.0 CJC=12p MJC=0.7 VJC=1.0 FC=0.5 TF=550p XTF=20000 VTF=10 ITF=3.5 TR=10n BR=4 IKR=11 EG=1.1 XTB=1.5 XTI=3 NC=15.5 ISC=0.5f VAR=100)',
  '2N5401': '.model 2N5401 PNP(IS=25f BF=220 VAF=196 IKF=0.2 ISE=2f NE=1.4 NF=1 RB=60 RC=2 RE=0.1 CJE=35p MJE=0.40 VJE=0.75 CJC=15p MJC=0.55 VJC=0.75 FC=0.5 TF=800p XTF=60 VTF=0 ITF=4 TR=1.5n BR=4 IKR=0 EG=1.1 XTB=1.5 XTI=3 NC=2 ISC=0)',
  '2N5551': '.model 2N5551 NPN(IS=9f BF=125 VAF=667 IKF=0.09 ISE=1f NE=1.3 NF=1 RB=92 RC=1 RE=0.1 CJE=45p MJE=0.35 VJE=0.75 CJC=4.9p MJC=0.30 VJC=0.75 FC=0.5 TF=565p XTF=300 VTF=5 ITF=2.0 TR=1.2n BR=3 IKR=0 EG=1.1 XTB=1.5 XTI=3 NC=2 ISC=0)',
  'KSA1381': '.model KSA1381 PNP(IS=50f BF=160 VAF=328 IKF=0.5 ISE=10f NE=1.5 NF=1 RB=17 RC=4.1 RE=0.05 CJE=71p MJE=0.35 VJE=0.75 CJC=8p MJC=0.35 VJC=0.55 FC=0.5 TF=900p XTF=10000 VTF=35 ITF=20 TR=1n BR=1.6 IKR=0.09 EG=0.6 XTB=0.9 XTI=3 NC=2 ISC=3.2e-10 VAR=100)',
  'KSC3503': '.model KSC3503 NPN(IS=40f BF=170 VAF=769 IKF=0.08 ISE=200f NE=1.5 NF=1.0 RB=75 RC=1.5 RE=0.1 CJE=95p MJE=0.35 VJE=0.75 CJC=7p MJC=0.35 VJC=0.75 FC=0.5 TF=585p XTF=10000 VTF=35 ITF=20 TR=10n BR=0.6 IKR=0.05 EG=0.75 XTB=1.5 XTI=3 NC=1.5 ISC=7f NR=1.0 VAR=100 IRB=3e-6 RBM=0.035)',
  // Fairchild/onsemi vendor model, as in BJT.lib
  'KSA1381v': '.model KSA1381v PNP(IS=5.5544E-14 BF=148 BR=1.592 ISE=2.0546f NE=1.5 ISC=3.24807E-10 NC=2 VAF=580 VAR=100 IKF=0.2163 IKR=0.087544 RB=10.18 RE=0.0512 RC=4.072 CJE=9.572p VJE=0.748 MJE=0.371 FC=0.5 CJC=1.147p VJC=0.541 MJC=0.329 TF=1.0312E-09 XTB=0.907 EG=0.62 XTI=3)',
  // Library (Toshiba-style) models as found: CJE=0.1p (no Cje at all), 2SA1358 CJC gives 5 pF at 10 V, datasheet says 30 pF
  '2SC3421raw': '.model 2SC3421raw NPN(BR=0.01 CJE=1E-13 EG=1.11 FC=0.5 IKF=0.373 IKR=1 IRB=0.0283 IS=1.07E-14 ISC=1E-13 ISE=6.38E-14 ITF=0 MJC=0.33 MJE=0.33 NC=2 NE=1.22 NF=0.898 NR=1.1 RB=9.33 RBM=1.24 RE=0.000124 TR=1.9743E-6 VAF=31.6 VAR=50 VJC=0.75 VJE=0.75 VTF=1E+06 XTB=2.4 XTI=2.5 BF=215 CJC=36.1p RC=0.264 TF=1.32n XTF=1)',
  '2SA1358raw': '.model 2SA1358raw PNP(BR=0.01 CJE=1E-13 EG=1.11 FC=0.5 IKF=0.855 IKR=1 IRB=0.000289 IS=3.62E-14 ISC=1E-13 ISE=5.78E-11 ITF=0 MJC=0.33 MJE=0.33 NC=2 NE=2 NF=0.915 NR=1.14 RB=50 RBM=1 RE=0.0001 TR=10n VAF=20.8 VAR=50 VJC=0.75 VJE=0.75 VTF=1E+06 XTB=1.8 XTI=2.5 BF=116 CJC=12.5p RC=0.727 TF=1.33n XTF=1)',
  // Corrected to the Toshiba datasheet: Cob 15 pF (NPN) / 30 pF (PNP) at |Vcb| 10 V, and a Cje of 100 pF (die of this size)
  '2SC3421': '.model 2SC3421 NPN(BR=0.01 CJE=100p EG=1.11 FC=0.5 IKF=0.373 IKR=1 IRB=0.0283 IS=1.07E-14 ISC=1E-13 ISE=6.38E-14 ITF=0 MJC=0.33 MJE=0.33 NC=2 NE=1.22 NF=0.898 NR=1.1 RB=9.33 RBM=1.24 RE=0.000124 TR=1.9743E-6 VAF=31.6 VAR=50 VJC=0.75 VJE=0.75 VTF=1E+06 XTB=2.4 XTI=2.5 BF=215 CJC=36.1p RC=0.264 TF=1.32n XTF=1)',
  '2SA1358': '.model 2SA1358 PNP(BR=0.01 CJE=100p EG=1.11 FC=0.5 IKF=0.855 IKR=1 IRB=0.000289 IS=3.62E-14 ISC=1E-13 ISE=5.78E-11 ITF=0 MJC=0.33 MJE=0.33 NC=2 NE=2 NF=0.915 NR=1.14 RB=50 RBM=1 RE=0.0001 TR=10n VAF=20.8 VAR=50 VJC=0.75 VJE=0.75 VTF=1E+06 XTB=1.8 XTI=2.5 BF=116 CJC=72p RC=0.727 TF=1.33n XTF=1)',
}

export type Parts = Record<string, string>  // ref -> model name
/** bb0 with parts swapped to other models, RV1_1 set, all models' TF/CJC/CJE times `slow`. */
export type Vals = Record<string, string>  // element name -> SPICE value ('0' on a C removes it)
export type Scale = Record<string, Record<string, number>>  // ref -> {PARAM: factor}, on that part's own copy of its model
export function build(parts: Parts, rv?: number, slow = 1, vals: Vals = {}, scale: Scale = {}): Design {
  const d = design(`${S}/${process.env.BASE ?? "bb0"}.json`)
  let lines = [...d.lines]
  let fb = d.fb
  for (const [ref, v] of Object.entries(vals)) {
    const i = lines.findIndex((l) => l.split(' ')[0] === ref)
    if (i < 0) throw new Error(`no ${ref}`)
    if (v === '0' && ref.startsWith('C')) { lines.splice(i, 1); fb = fb.filter((r) => r !== ref); continue }
    const p = lines[i].split(' '); p[p.length - 1] = v; lines[i] = p.join(' ')
  }
  for (const [ref, m] of Object.entries(parts)) {
    const i = lines.findIndex((l) => l.split(' ')[0] === ref)
    const p = lines[i].split(' '); p[p.length - 1] = m; lines[i] = p.join(' ')
    if (!lines.some((l) => l.toLowerCase().startsWith(`.model ${m.toLowerCase()} `))) lines.push(MODELS[m])
  }
  for (const [ref, f] of Object.entries(scale)) {
    const i = lines.findIndex((l) => l.split(' ')[0] === ref)
    const p = lines[i].split(' '); const m = p[p.length - 1]; const own = `${m}_${ref}`; p[p.length - 1] = own; lines[i] = p.join(' ')
    const s0 = lines.findIndex((l) => new RegExp(`^\\.model\\s+${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s`, 'i').test(l))
    const block = [lines[s0].replace(new RegExp(`^(\\.model\\s+)\\S+`, 'i'), `$1${own}`)]
    for (let k = s0 + 1; lines[k]?.startsWith('+'); k++) block.push(lines[k])
    let text = block.join('\n')
    for (const [q, x] of Object.entries(f)) {
      const re = new RegExp(`\\b${q}=([\\d.]+(?:E[-+]?\\d+)?)([pfnumk]?)`, 'i')
      if (re.test(text)) text = text.replace(re, (_, v, u) => `${q}=${(parseFloat(v) * x).toPrecision(4)}${u}`)
    }
    lines.push(...text.split('\n'))
  }
  if (rv !== undefined) { const i = lines.findIndex((l) => l.split(' ')[0] === 'RV1_1'); const p = lines[i].split(' '); p[p.length - 1] = String(rv); lines[i] = p.join(' ') }
  if (slow !== 1) {
    // only .model lines and their + continuations
    let inModel = false
    lines = lines.map((l) => {
      if (/^\.model/i.test(l)) inModel = !/^\.model\s+\S+\s+D\b/i.test(l) && !/LM385/i.test(l); else if (!l.startsWith('+')) inModel = false
      return inModel ? l.replace(/\b(TF|CJC|CJE)=([\d.]+(?:E[-+]?\d+)?)([pfnu]?)/gi, (_, q, v, u) => `${q}=${(parseFloat(v) * slow).toPrecision(4)}${u}`) : l
    })
  }
  return { ...d, lines, fb }
}
const rvOf = (d: Design) => parseFloat(d.lines.find((l) => l.split(' ')[0] === 'RV1_1')!.split(' ').pop()!)
export async function trim(parts: Parts, iq: number, vals: Vals = {}) {
  let lo = Math.log(100), hi = Math.log(20000), last = 0
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2
    const q = await dc(build(parts, Math.exp(mid), 1, vals)); last = q.iq
    if (q.iq > iq) lo = mid; else hi = mid
  }
  return { rv: Math.exp((lo + hi) / 2), iq: last }
}
export async function opInfo(d: Design) {
  const refs = ['q6', 'q9', 'q11']
  const save = refs.flatMap((q) => [`@${q}[ic]`, `@${q}[cmu]`, `@${q}[cbx]`, `@${q}[cpi]`, `@${q}[gm]`])
  const r = await runInEngine([...d.lines, `V_IN ${d.vin} 0 DC 0`, `.save all ${save.join(' ')}`, '.op', '.end'].join('\n'))
  const g = (n: string) => { const v = r.vectors.find((x) => x.name.toLowerCase() === n.toLowerCase()); const x = v?.values[0] as number | { real: number }; return typeof x === 'number' ? x : x?.real ?? NaN }
  const out: Record<string, unknown> = {}
  for (const q of refs) {
    const line = d.lines.find((l) => l.split(' ')[0].toLowerCase() === q)!.split(' ')
    const vc = g(`v(${line[1]})`), ve = g(`v(${line[3]})`), vb = g(`v(${line[2]})`)
    const ic = g(`i(@${q}[ic])`), gm = g(`@${q}[gm]`), cpi = g(`@${q}[cpi]`), cbc = g(`@${q}[cmu]`) + g(`@${q}[cbx]`)
    out[q] = { ic: ic * 1e3, vce: vc - ve, vcb: vc - vb, pmw: Math.abs(ic * (vc - ve)) * 1e3, cbc: cbc * 1e12, cpi: cpi * 1e12, ft: gm / (2 * Math.PI * (cpi + cbc)) / 1e6 }
  }
  return out
}
export const LEVELS = [null, -2.5, 2.5, -5, 5, -8, 8]
export async function evaluate(name: string, parts: Parts) {
  const t0 = Date.now()
  const { rv, iq } = await trim(parts, 0.0182)
  const d = build(parts, rv)
  const out: Record<string, unknown> = { name, parts, rv, iq: iq * 1e3 }
  const save = () => fs.writeFileSync(`${S}/tr_${name}.json`, JSON.stringify(out, null, 1))
  out.dc = await dc(d)
  out.op = await opInfo(d); save()
  const per = [] as unknown[]
  let pm = 999, gm = 999
  for (const l of LEVELS) { const r = await loopGain(d, l); per.push(r); pm = Math.min(pm, Number.isFinite(r.pm) ? r.pm : -999); gm = Math.min(gm, Number.isFinite(r.gm) ? r.gm : 99) }
  out.loop = per; out.pm = pm; out.gm = gm; save()
  const ds = build(parts, rv, 1.5)
  let pms = 999, gms = 999
  for (const l of LEVELS) { const r = await loopGain(ds, l); pms = Math.min(pms, Number.isFinite(r.pm) ? r.pm : -999); gms = Math.min(gms, Number.isFinite(r.gm) ? r.gm : 99) }
  out.slow = { pm: pms, gm: gms }; save()
  out.cl = await closedLoop(d); save()
  out.thd = { k1_8: await harmonics(d, 8, 1000), k20_1: await harmonics(d, 1, 20000), k20_8: await harmonics(d, 8, 20000) }; save()
  const sq = await square(d, 8, 20e-9, 20000, 2e-9) as Record<string, unknown>
  out.sq = sq; out.secs = (Date.now() - t0) / 1000; save()
  void rvOf
  return out
}
export const CASES: Record<string, Parts> = {
  base: {},
  d_2222_3906: { Q9: '2N2222A', Q11: '2N3906' },
  d_3421_1358: { Q9: '2SC3421', Q11: '2SA1358' },
  d_3421_1358raw: { Q9: '2SC3421raw', Q11: '2SA1358raw' },
  d_5551_5401: { Q9: '2N5551', Q11: '2N5401' },
  d_3503_1381: { Q9: 'KSC3503', Q11: 'KSA1381' },
  d_5551_3906: { Q9: '2N5551', Q11: '2N3906' },
  d_2222_5401: { Q9: '2N2222A', Q11: '2N5401' },
  v_3906: { Q6: '2N3906' },
  v_5401: { Q6: '2N5401' },
}

export async function margins(d: Design) {
  const per = [] as Awaited<ReturnType<typeof loopGain>>[]
  for (const l of LEVELS) per.push(await loopGain(d, l))
  const pmv = per.map((r) => (Number.isFinite(r.pm) ? r.pm : -999)), gmv = per.map((r) => (Number.isFinite(r.gm) ? r.gm : 99))
  const pm = Math.min(...pmv), gm = Math.min(...gmv)
  return { pm, gm, pmAt: per[pmv.indexOf(pm)].level, gmAt: per[gmv.indexOf(gm)].level, fu: per[0].fu, t20k: per[0].t20k, per: per.map((r) => [r.level, +r.pm.toFixed(1), +r.gm.toFixed(1), +(r.fu / 1e6).toFixed(2), +(r.f180 / 1e6).toFixed(2)]) }
}

/** Full check of a value set (R6/C3/C8 etc.) with the standard parts. */
export async function evalVals(name: string, vals: Vals) {
  const { rv, iq } = await trim({}, 0.0182, vals)
  const d = build({}, rv, 1, vals)
  const out: Record<string, unknown> = { name, vals, rv, iq: iq * 1e3 }
  const save = () => fs.writeFileSync(`${S}/cv_${name}.json`, JSON.stringify(out, null, 1))
  out.op = await opInfo(d)
  out.m = await margins(d); save()
  out.slow = await margins(build({}, rv, 1.5, vals)); save()
  out.cl = await closedLoop(d); save()
  out.thd = { k1_8: await harmonics(d, 8, 1000), k20_1: await harmonics(d, 1, 20000), k20_8: await harmonics(d, 8, 20000) }; save()
  const strip = (x: Record<string, unknown>) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== 't' && k !== 'v'))
  out.sq5 = strip(await square(d, 5, 20e-9, 20000, 2e-9) as Record<string, unknown>); save()
  out.sq8 = strip(await square(d, 8, 20e-9, 20000, 2e-9) as Record<string, unknown>); save()
  out.done = true; save()
  return out
}
