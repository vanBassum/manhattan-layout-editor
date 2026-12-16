import { it } from 'vitest'
import { cap2 } from './cap2'
it('cap2 a', () => cap2('nu', {}, 27, ['geen', 'Z10/100n', 'Z4.7/220n']), 3600000)
