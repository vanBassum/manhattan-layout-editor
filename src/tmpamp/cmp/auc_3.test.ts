import { it } from 'vitest'
import { cap2 } from './cap2'
it('c120 cap', () => cap2('C3 120p Iq60', { C3: '120p' }, 60, ['geen']), 3600000)
