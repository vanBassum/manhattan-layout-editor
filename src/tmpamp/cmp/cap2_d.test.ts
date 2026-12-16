import { it } from 'vitest'
import { cap2 } from './cap2'
it('cap2 d', () => cap2('C3 270p Iq60 R12/13 0.22', { C3: '270p', R12: '0.22', R13: '0.22' }, 60, ['L2.2u//4.7', 'Z10/100n+L2.2u//10']), 3600000)
