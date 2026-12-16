import { it } from 'vitest'
import { finalist } from './bbf'
it('fin P3i50', () => finalist('P3i50', { R3: 330, R6: 120, R9: 47, R18: 68, R4: 22000, C3: 22, C8: 1.5, iq: 50, tau8: 0 }), 7200000)
