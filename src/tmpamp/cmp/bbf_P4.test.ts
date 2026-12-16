import { it } from 'vitest'
import { finalist } from './bbf'
it('fin P4', () => finalist('P4', { R3: 220, R6: 180, R9: 47, R18: 68, R4: 22000, C3: 27, C8: 1.5, iq: 80, tau8: 0 }), 7200000)
