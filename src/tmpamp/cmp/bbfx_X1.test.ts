import { it } from 'vitest'
import { finalist } from './bbf'
import { OUT } from './bbx'
it('finx X1', () => finalist('X1', { R3: 150, R6: 330, R9: 150, R18: 68, R4: 22000, C3: 56, C8: 0, iq: 50, tau8: 0 }, OUT, 'bb_finx'), 7200000)
