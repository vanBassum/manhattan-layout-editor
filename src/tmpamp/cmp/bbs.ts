import { nominal, log, type Cfg } from './bb'
const pick = <T,>(a: T[], r: () => number) => a[Math.floor(r() * a.length)]
export async function sample(shard: number, n: number) {
  let s = 12345 + shard * 7919
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648)
  const seen = new Set<string>()
  const F: Cfg = { R3: 1000, R6: 330, R9: 100, R18: 150, R4: 22000, C3: 15, tau8: 33e-9, iq: 18 }
  const list: Cfg[] = shard === 0 ? [F, { ...F, R6: 1000, C3: 22, tau8: 48.4e-9 }] : []
  while (list.length < n) {
    const c: Cfg = { R3: pick([1000, 680, 470, 330, 220], rnd), R6: pick([1000, 680, 470, 330, 220, 150], rnd), R9: pick([100, 68, 47, 33], rnd), R18: pick([330, 220, 150, 100, 68, 47, 33, 22], rnd), R4: pick([22000, 10000, 4700], rnd), C3: pick([4.7, 5.6, 6.8, 8.2, 10, 12, 15, 18, 22, 27, 33], rnd), tau8: pick([0, 11e-9, 22e-9, 33e-9, 48e-9, 73e-9], rnd), iq: pick([18, 30, 50], rnd) }
    const k = JSON.stringify(c); if (seen.has(k)) continue; seen.add(k); list.push(c)
  }
  for (const c of list) { try { log('bb_s1.jsonl', await nominal(c)) } catch (e) { log('bb_s1.jsonl', { cfg: c, error: String(e).slice(0, 200) }) } }
}
