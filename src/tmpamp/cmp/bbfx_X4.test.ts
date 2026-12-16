import { it } from 'vitest'
import { finalist } from './bbf'
import { OUT } from './bbx'
it('finx X4', () => finalist('X4', { R3: 220, R6: 100, R9: 39, R18: 180, R4: 22000, C3: 10, C8: 1, iq: 80, tau8: 0 }, OUT, 'bb_finx'), 7200000)
