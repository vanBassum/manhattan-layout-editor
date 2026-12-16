import { it } from 'vitest'
import { finalist } from './bbf'
import { OUT } from './bbx'
it('finx X3', () => finalist('X3', { R3: 560, R6: 220, R9: 68, R18: 150, R4: 15000, C3: 15, C8: 1, iq: 50, tau8: 0 }, OUT, 'bb_finx'), 7200000)
