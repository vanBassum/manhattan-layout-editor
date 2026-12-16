import { it } from 'vitest'
import { matrix } from './capm'
it('cap a6', () => matrix('audionow', 'zobel', { C3: '150p' }, '_C3-150p'), 3600000)
