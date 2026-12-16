import { it } from 'vitest'
import { finalist } from './bbf'
import { AU } from './au.test'
it('au r9', () => finalist('iq40r33', { ...AU, iq: 40, R9: 33 }, {}, 'au'), 3600000)
