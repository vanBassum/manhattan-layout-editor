import { it } from 'vitest'
import { finalist } from './bbf'
import { AU } from './au.test'
it('au iq40', () => finalist('iq40', { ...AU, iq: 40 }, {}, 'au'), 3600000)
