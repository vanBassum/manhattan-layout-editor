import { it } from 'vitest'
import { finalist } from './bbf'
it('fin F', () => finalist('F', { R3: 1000, R6: 330, R9: 100, R18: 150, R4: 22000, C3: 15, C8: 1.5, iq: 18, tau8: 0 }), 7200000)
