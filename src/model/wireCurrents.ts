import type { Point, Wire } from './types'

/** Current that enters the wiring of a net at a point, e.g. out of a part's pin; undefined when unknown. */
export interface Injection {
  at: Point
  amps: number | undefined
}

/** A stretch of a wire between two points where something joins it, and what flows along it from `from` to `to`. */
export interface WirePiece {
  /** Index of the wire it is part of, among the wires given. */
  wire: number
  from: Point
  to: Point
  /** Undefined where the currents known do not settle it. */
  amps: number | undefined
}

const EPS = 1e-6
const keyOf = (p: Point) => `${Math.round(p.x * 1000) / 1000},${Math.round(p.y * 1000) / 1000}`

/** Where `p` lies along wire `w` from its first end, 0 to 1; undefined when it is not on it. */
function along(p: Point, w: Wire): number | undefined {
  const dx = w.x2 - w.x1
  const dy = w.y2 - w.y1
  const length2 = dx * dx + dy * dy
  if (length2 < EPS) return undefined
  const t = ((p.x - w.x1) * dx + (p.y - w.y1) * dy) / length2
  const off = Math.abs((p.x - w.x1) * dy - (p.y - w.y1) * dx) / Math.sqrt(length2)
  return off < EPS && t > -EPS && t < 1 + EPS ? t : undefined
}

/**
 * The current along each piece of a net's wires, by Kirchhoff's current law: what flows along a piece
 * is all that enters the wiring on one side of it, as long as nothing unknown enters on that side.
 * `wires` are the net's wires; `injections` what enters at its pins, labels and other points.
 * `joined` lists groups of points that connect without a wire, such as labels of one name; such a
 * group is a single point of the net here. Only wiring without loops settles: a piece in a loop
 * stays undefined.
 */
export function wireCurrents(wires: Wire[], injections: Injection[], joined: Point[][] = []): WirePiece[] {
  // Points that connect without a wire share one node.
  const alias = new Map<string, string>()
  for (const group of joined) for (const p of group) alias.set(keyOf(p), `joined:${keyOf(group[0])}`)
  const node = (p: Point) => alias.get(keyOf(p)) ?? keyOf(p)

  // Every wire splits where another wire's end, a pin or a label sits on it.
  const stops = [...wires.flatMap((w) => [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]), ...injections.map((i) => i.at)]
  const pieces: (Omit<WirePiece, 'amps'> & { a: string; b: string })[] = []
  wires.forEach((w, wire) => {
    const ts = [...new Set(stops.flatMap((p) => along(p, w) ?? []).map((t) => Math.min(1, Math.max(0, t))).concat([0, 1]))].sort((x, y) => x - y)
    const at = (t: number) => ({ x: w.x1 + (w.x2 - w.x1) * t, y: w.y1 + (w.y2 - w.y1) * t })
    for (let k = 1; k < ts.length; k++) {
      if (ts[k] - ts[k - 1] < EPS) continue
      const from = at(ts[k - 1])
      const to = at(ts[k])
      pieces.push({ wire, from, to, a: node(from), b: node(to) })
    }
  })

  // What enters at each node; unknown if anything unknown enters there.
  const known = new Map<string, number>()
  const unknown = new Set<string>()
  for (const { at, amps } of injections) {
    const n = node(at)
    if (amps === undefined) unknown.add(n)
    else known.set(n, (known.get(n) ?? 0) + amps)
  }

  const edges = new Map<string, number[]>()
  const link = (n: string, k: number) => edges.set(n, [...(edges.get(n) ?? []), k])
  pieces.forEach((piece, k) => {
    link(piece.a, k)
    link(piece.b, k)
  })
  const amps: (number | undefined)[] = pieces.map(() => undefined)

  const visited = new Set<string>()
  for (const start of edges.keys()) {
    if (visited.has(start)) continue
    // One connected part of the wiring, walked depth first from `start`.
    const order: string[] = []
    const parentEdge = new Map<string, number>()
    const stack = [start]
    visited.add(start)
    const seenEdges = new Set<number>()
    let loops = false
    while (stack.length) {
      const n = stack.pop()!
      order.push(n)
      for (const k of edges.get(n) ?? []) {
        if (seenEdges.has(k)) continue
        seenEdges.add(k)
        const other = pieces[k].a === n ? pieces[k].b : pieces[k].a
        if (other === n || visited.has(other)) {
          loops = true
          continue
        }
        visited.add(other)
        parentEdge.set(other, k)
        stack.push(other)
      }
    }
    if (loops) continue

    const totalKnown = order.reduce((sum, n) => sum + (known.get(n) ?? 0), 0)
    const totalUnknown = order.filter((n) => unknown.has(n)).length
    // With nothing unknown, what enters must add up to nothing; if not, something unseen enters too.
    const scale = order.reduce((sum, n) => sum + Math.abs(known.get(n) ?? 0), 0)
    if (totalUnknown === 0 && Math.abs(totalKnown) > 1e-6 * scale + 1e-12) continue
    // Sums over each node's subtree, children before parents.
    const subKnown = new Map(order.map((n) => [n, known.get(n) ?? 0]))
    const subUnknown = new Map(order.map((n) => [n, unknown.has(n) ? 1 : 0]))
    for (const n of [...order].reverse()) {
      const k = parentEdge.get(n)
      if (k === undefined) continue
      const parent = pieces[k].a === n ? pieces[k].b : pieces[k].a
      subKnown.set(parent, subKnown.get(parent)! + subKnown.get(n)!)
      subUnknown.set(parent, subUnknown.get(parent)! + subUnknown.get(n)!)
      // Towards the parent flows all that enters below, if that is all known; else, if all above is known, the opposite of it.
      const towardsParent =
        subUnknown.get(n) === 0
          ? subKnown.get(n)!
          : totalUnknown - subUnknown.get(n)! === 0
            ? -(totalKnown - subKnown.get(n)!)
            : undefined
      if (towardsParent === undefined) continue
      amps[k] = pieces[k].a === n ? towardsParent : -towardsParent
    }
  }

  return pieces.map(({ wire, from, to }, k) => ({ wire, from, to, amps: amps[k] }))
}
