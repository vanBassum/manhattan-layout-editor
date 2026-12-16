import { it } from 'vitest'
import { finalist } from './bbf'
import { AU } from './au.test'
it('au iq60', () => finalist('iq60', { ...AU, iq: 60 }, {}, 'au'), 3600000)
