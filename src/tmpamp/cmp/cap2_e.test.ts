import { it } from 'vitest'
import { cap2 } from './cap2'
it('cap2 e', () => cap2('C3 150p Iq60', { C3: '150p' }, 60, ['geen', 'Z10/100n', 'Z4.7/220n', 'Z10/100n+L2.2u//10']), 3600000)
