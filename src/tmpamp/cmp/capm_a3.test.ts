import { it } from 'vitest'
import { matrix } from './capm'
it('cap a3', () => matrix('audionow', 'zL22', { C3: '120p' }, '_C3-120p'), 3600000)
