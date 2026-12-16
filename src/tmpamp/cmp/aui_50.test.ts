import { it } from 'vitest'
import { finalist } from './bbf'
import { AU } from './au.test'
it('au iq50', () => finalist('iq50', { ...AU, iq: 50 }, {}, 'au'), 3600000)
