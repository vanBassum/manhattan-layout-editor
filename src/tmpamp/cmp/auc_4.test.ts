import { it } from 'vitest'
import { cap2 } from './cap2'
it('c100 cap', () => cap2('C3 100p Iq60', { C3: '100p' }, 60, ['geen']), 3600000)
