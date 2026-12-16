import { it } from 'vitest'
import { finalist } from './bbf'
import { OUT } from './bbx'
it('finx X2', () => finalist('X2', { R3: 1500, R6: 330, R9: 100, R18: 220, R4: 6800, C3: 12, C8: 1, iq: 40, tau8: 0 }, OUT, 'bb_finx'), 7200000)
