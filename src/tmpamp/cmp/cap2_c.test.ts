import { it } from 'vitest'
import { cap2 } from './cap2'
it('cap2 c', () => cap2('C3 270p Iq60 R12/13 0.22', { C3: '270p', R12: '0.22', R13: '0.22' }, 60, ['geen', 'Z10/100n', 'Z4.7/220n']), 3600000)
