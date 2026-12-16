import { it } from 'vitest'
import { evaluate, CASES } from './tr'
it('v_5401', () => evaluate('v_5401', CASES['v_5401']), 3600000)
