import { it } from 'vitest'
import { finalist } from './bbf'
import { AU } from './au.test'
it('c150', () => finalist('c150iq60', { ...AU, C3: 150, iq: 60 }, {}, 'au'), 3600000)
