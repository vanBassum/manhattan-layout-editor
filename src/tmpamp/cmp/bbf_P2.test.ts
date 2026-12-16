import { it } from 'vitest'
import { finalist } from './bbf'
it('fin P2', () => finalist('P2', { R3: 150, R6: 100, R9: 39, R18: 68, R4: 22000, C3: 27, C8: 1, iq: 70, tau8: 0 }), 7200000)
