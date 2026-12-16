import { it } from 'vitest'
import { evaluate, CASES } from './tr'
it('d_3503_1381', () => evaluate('d_3503_1381', CASES['d_3503_1381']), 3600000)
