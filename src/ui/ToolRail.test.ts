import { describe, expect, it } from 'vitest'
import { fittingCount } from './ToolRail'

describe('fittingCount', () => {
  const edges = [60, 120, 180, 240]

  it('shows every button when the last one fits, with no room kept for More', () => {
    expect(fittingCount(edges, 240, 60)).toBe(4)
  })

  it('keeps room for the More button when not all fit', () => {
    // 239 px: the last does not fit; More (60 px) and its 4 px gap leave 175 px, room for two.
    expect(fittingCount(edges, 239, 60)).toBe(2)
  })

  it('can put every button in More', () => {
    expect(fittingCount(edges, 100, 60)).toBe(0)
  })
})
