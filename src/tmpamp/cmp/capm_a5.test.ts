import { it } from 'vitest'
import { matrix } from './capm'
it('cap a5', () => matrix('audionow', 'geen', { C3: '150p' }, '_C3-150p'), 3600000)
