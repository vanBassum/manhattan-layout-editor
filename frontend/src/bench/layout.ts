/**
 * Where panels stand on the bench. The bench is a grid of square cells of a fixed size that goes on to the right and
 * down: positions are in cells, so a panel keeps its place and size whatever the size of the window.
 */

/** The side of a cell, in pixels at 100%. */
export const cell = 64

/** The smallest a panel can get, in cells. */
export const minSize = { w: 4, h: 2 } as const

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Placement extends Rect {
  /** What stands in it. */
  id: string
}

/** The same rectangle, made to fit the grid: not left of or above it, and not smaller than the least. */
export function fit({ x, y, w, h }: Rect): Rect {
  return {
    x: Math.max(0, x),
    y: Math.max(0, y),
    w: Math.max(minSize.w, w),
    h: Math.max(minSize.h, h),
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
 * gets smaller than minSize or goes left of or above the grid.
 */
export function stretch(from: Rect, edge: Edge, dx: number, dy: number): Rect {
  let { x, y, w, h } = from
  if (edge.includes("e")) w = Math.max(minSize.w, w + dx)
  if (edge.includes("w")) {
    const left = Math.min(Math.max(0, x + dx), x + w - minSize.w)
    w = x + w - left
    x = left
  }
  if (edge.includes("s")) h = Math.max(minSize.h, h + dy)
  if (edge.includes("n")) {
    const top = Math.min(Math.max(0, y + dy), y + h - minSize.h)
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

/** The rectangle around all panels, in cells; null without any. */
export function boundsOf(layout: Rect[]): Rect | null {
  if (layout.length === 0) return null
  const left = Math.min(...layout.map((p) => p.x))
  const top = Math.min(...layout.map((p) => p.y))
  const right = Math.max(...layout.map((p) => p.x + p.w))
  const bottom = Math.max(...layout.map((p) => p.y + p.h))
  return { x: left, y: top, w: right - left, h: bottom - top }
}

/**
 * The first free place of a size, column by column from the top left: where a new panel stands until it is moved.
 * Columns are as high as the panels already there, so new ones stack beside them before they go further right.
 */
export function findRoom(
  layout: Placement[],
  size: { w: number; h: number }
): Rect {
  const height = Math.max(size.h, ...layout.map((p) => p.y + p.h))
  for (let x = 0; ; x++) {
    for (let y = 0; y + size.h <= height; y++) {
      const rect = { x, y, ...size }
      if (isFree(rect, layout)) return rect
    }
  }
}
