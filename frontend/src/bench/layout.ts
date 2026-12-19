/**
 * Where panels stand on the bench. The bench is a grid of cells that always fills the screen: positions are in
 * cells, not pixels, so a larger window makes everything larger and nothing falls off.
 */
export const grid = { cols: 24, rows: 12 } as const

/** The smallest a panel can get, in cells. */
export const minSize = { w: 4, h: 2 } as const

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Placement extends Rect {
  /** The instrument in it. */
  id: string
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

/** The same rectangle, made to fit the grid. */
export function fit({ x, y, w, h }: Rect): Rect {
  const width = clamp(w, minSize.w, grid.cols)
  const height = clamp(h, minSize.h, grid.rows)
  return {
    x: clamp(x, 0, grid.cols - width),
    y: clamp(y, 0, grid.rows - height),
    w: width,
    h: height,
  }
}

export const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** Whether the rectangle is free of all panels but the one with this id. */
export const isFree = (rect: Rect, layout: Placement[], ignoreId?: string) =>
  layout.every((p) => p.id === ignoreId || !overlaps(rect, p))

/**
 * Puts a panel somewhere else or makes it another size, if there is room. A panel never covers another one: when
 * the new place is taken, the layout stays as it was.
 */
export function place(layout: Placement[], id: string, to: Rect): Placement[] {
  const rect = fit(to)
  if (!isFree(rect, layout, id)) return layout
  return layout.map((p) => (p.id === id ? { id, ...rect } : p))
}

/** A side or corner of a panel, as on a compass: drag it to resize, like a window. */
export type Edge = "n" | "e" | "s" | "w" | "ne" | "nw" | "se" | "sw"

export const edges: Edge[] = ["n", "e", "s", "w", "ne", "nw", "se", "sw"]

/**
 * The rectangle with one side or corner moved by dx, dy cells. The opposite sides stay where they are; it never
 * gets smaller than minSize or leaves the grid.
 */
export function stretch(from: Rect, edge: Edge, dx: number, dy: number): Rect {
  let { x, y, w, h } = from
  if (edge.includes("e")) w = clamp(w + dx, minSize.w, grid.cols - x)
  if (edge.includes("w")) {
    const left = clamp(x + dx, 0, x + w - minSize.w)
    w = x + w - left
    x = left
  }
  if (edge.includes("s")) h = clamp(h + dy, minSize.h, grid.rows - y)
  if (edge.includes("n")) {
    const top = clamp(y + dy, 0, y + h - minSize.h)
    h = y + h - top
    y = top
  }
  return { x, y, w, h }
}

/**
 * Resizes a panel as far towards dx, dy as the other panels let it: it stops against a neighbour instead of
 * not moving at all.
 */
export function stretchFree(
  layout: Placement[],
  id: string,
  from: Rect,
  edge: Edge,
  dx: number,
  dy: number
): Rect {
  for (let i = Math.abs(dx); i >= 0; i--) {
    for (let j = Math.abs(dy); j >= 0; j--) {
      const rect = stretch(from, edge, Math.sign(dx) * i, Math.sign(dy) * j)
      if (isFree(rect, layout, id)) return rect
    }
  }
  return from
}
