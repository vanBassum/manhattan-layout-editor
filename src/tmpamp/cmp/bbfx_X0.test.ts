import { it } from 'vitest'
import { finalist } from './bbf'
import { OUT } from './bbx'
it('finx X0', () => finalist('X0', { R3: 1000, R6: 1000, R9: 100, R18: 150, R4: 22000, C3: 22, C8: 2.2, iq: 18, tau8: 0 }, OUT, 'bb_finx'), 7200000)
