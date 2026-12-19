/** Where the bench is looked at: how far its first cell is from the top left, in pixels. The cells do not zoom. */
export interface BenchView {
  x: number
  y: number
}

/** With a little room before the first cell. */
export const startView: BenchView = { x: 16, y: 16 }
