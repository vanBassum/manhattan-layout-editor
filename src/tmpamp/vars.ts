import type { Kit, Mod } from './amp'

export const opts = { thd: true }

const emitter = (k: Kit, q: string, r: string) => {
  const p = k.get(q).split(' ')
  const node = `${q.toLowerCase()}e`
  k.add(`R_${q}E ${node} ${p[3]} ${r}`)
  p[3] = node
  k.replace(q, p.join(' '))
}
export const degen = (k: Kit, r: string) => { emitter(k, 'Q3', r); emitter(k, 'Q4', r) }
export const vasR = (k: Kit, r: string) => emitter(k, 'Q6', r)
export const lead = (k: Kit, c: string) => k.add(`C_L ${k.n('FB')} ${k.n('Q4.2')} ${c}`)
export const zobel = (k: Kit, r = '10', c = '100n') => k.add(`R_Z ${k.n('VOUT')} zob ${r}`, `C_Z zob 0 ${c}`)
const pair = (a: string, b: string, v: string) => (k: Kit) => { k.set(a, v); k.set(b, v) }
const c3 = (v: string): Mod => (k) => k.set('C3', v)
const all = (...m: Mod[]): Mod => (k) => m.forEach((f) => f(k))

/** Feedback network scaled: R4 = top, R5 = top/10, R1 matches R4 for offset, C2 grows to keep the LF corner. */
export const fb = (top: number): Mod => (k) => {
  k.set('R4', String(top)); k.set('R5', String(top / 10)); k.set('R1', String(top))
  k.set('C2', String(22e-6 * (120e3 / top)))
  k.set('C1', String(2.2e-6 * Math.max(1, 43e3 / top)))
}

/** Tail and VAS current scaled by `x` (R3, R6 = 2k / x). */
export const cur = (x: number): Mod => (k) => { k.set('R3', String(2000 / x)); k.set('R6', String(2000 / x)) }

/** Two-pole compensation: C3 split in two caps of `c` each, junction to ground through `r`. */
export const tpc = (c: string, r: string): Mod => (k) => {
  const [, a, b] = k.get('C3').split(' ')
  k.replace('C3', `C3 ${a} tpc ${c}`)
  k.add(`C3B tpc ${b} ${c}`, `R_TPC tpc 0 ${r}`)
}
const L = (c: string): Mod => (k) => lead(k, c)
const D = (r: string): Mod => (k) => degen(k, r)

export const pr = (a: string, b: string, v: string) => pair(a, b, v)
const B = all(fb(22e3), L('2.2p'))

/** Makes the named transistor models slower: TF and CJC times `x`. */
export const slow = (names: string[], x: number): Mod => (k) => {
  let current = ''
  for (let i = 0; i < k.lines.length; i++) {
    const m = /^\.model\s+(\S+)/i.exec(k.lines[i])
    if (m) current = m[1]
    else if (!k.lines[i].startsWith('+')) current = ''
    if (!names.includes(current)) continue
    k.lines[i] = k.lines[i].replace(/\b(TF|CJC)=([\d.]+)([pfn]?)/gi, (_, p, v, u) => `${p}=${(parseFloat(v) * x).toPrecision(3)}${u}`)
  }
}
const leadR = (c: string, r: string): Mod => (k) => k.add(`C_L ${k.n('FB')} lr ${c}`, `R_L lr ${k.n('Q4.2')} ${r}`)
const SO = slow(['BD139', 'BD140'], 2)
const SD = slow(['BC546', 'BC556'], 2)
const R = all(fb(22e3), D('47'), c3('22p'))

const SA = all(SO, SD)
const A = all(fb(22e3), D('220'), cur(2), c3('47p'))
const Bv = all(fb(22e3), D('47'), c3('22p'), L('2.2p'))
const Cv = all(fb(22e3), D('47'), tpc('47p', '22k'), L('2.2p'))
const Z = (k: Kit) => zobel(k)

export const M = (dg: string, c: string, l: string, i = 2): Mod => all(fb(22e3), D(dg), cur(i), c3(c), L(l))
const configs: [string, Mod][] = [
  ['I2 dg100 33p L2p2', M('100', '33p', '2.2p')],
  ['I2 dg100 33p L1p0', M('100', '33p', '1p')],
  ['I2 dg150 33p L1p5', M('150', '33p', '1.5p')],
  ['I2 dg150 22p L2p2', M('150', '22p', '2.2p')],
  ['I2 dg220 22p L2p2', M('220', '22p', '2.2p')],
  ['I2 dg100 22p L1p5', M('100', '22p', '1.5p')],
]
export const variants: [string, Mod, number?][] = [
  ...configs,
  ...configs.map(([n, m]) => [`${n} WORST`, all(m, SA, Z)] as [string, Mod]),
]

export const finals: [string, Mod][] = [
  ['nu (C3 100p)', c3('100p')],
  ['Robuust', M('150', '22p', '2.2p')],
  ['Robuust+zobel', all(M('150', '22p', '2.2p'), Z)],
  ['B (max, C3 22p)', Bv],
  ['B+zobel', all(Bv, Z)],
  ['C (TPC)+zobel', all(Cv, Z)],
]
