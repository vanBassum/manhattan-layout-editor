import { it } from 'vitest'
import { finalist } from './bbf'
it('fin P1', () => finalist('P1', { R3: 180, R6: 100, R9: 39, R18: 100, R4: 22000, C3: 15, C8: 1, iq: 80, tau8: 0 }), 7200000)
