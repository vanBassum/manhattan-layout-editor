import { it } from 'vitest'
import { cap2 } from './cap2'
it('cap2 f', () => cap2('Iq60', {}, 60, ['Z10/100n', 'Z4.7/220n', 'Z10/100n+L2.2u//10']), 3600000)
