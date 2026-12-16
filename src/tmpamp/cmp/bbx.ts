import { climb } from './bbo'
import type { Cfg } from './bb'
export const OUT = { Q8: '2SA1358', Q12: '2SC3421' }
export const STARTS: Cfg[] = [
  { R3: 1000, R6: 1000, R9: 100, R18: 150, R4: 22000, C3: 22, C8: 2.2, iq: 18, tau8: 0 },
  { R3: 1000, R6: 330, R9: 100, R18: 150, R4: 22000, C3: 15, C8: 1.5, iq: 18, tau8: 0 },
  { R3: 180, R6: 100, R9: 39, R18: 100, R4: 22000, C3: 15, C8: 1, iq: 80, tau8: 0 },
  { R3: 150, R6: 100, R9: 39, R18: 68, R4: 22000, C3: 27, C8: 1, iq: 70, tau8: 0 },
  { R3: 330, R6: 120, R9: 47, R18: 68, R4: 22000, C3: 22, C8: 1.5, iq: 80, tau8: 0 },
  { R3: 220, R6: 180, R9: 47, R18: 68, R4: 22000, C3: 27, C8: 1.5, iq: 80, tau8: 0 },
  { R3: 470, R6: 220, R9: 68, R18: 220, R4: 22000, C3: 33, C8: 2.2, iq: 30, tau8: 0 },
  { R3: 330, R6: 150, R9: 47, R18: 100, R4: 15000, C3: 47, C8: 3.3, iq: 50, tau8: 0 },
]
export const runX = (i: number) => climb(`x${i}`, STARTS[i], OUT, 'bb_optx.jsonl')
