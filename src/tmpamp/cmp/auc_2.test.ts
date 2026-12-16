import { it } from 'vitest'
import { finalist } from './bbf'
import { AU } from './au.test'
it('c120', () => finalist('c120iq60', { ...AU, C3: 120, iq: 60 }, {}, 'au'), 3600000)
