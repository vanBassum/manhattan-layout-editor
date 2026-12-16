import { it } from 'vitest'
import { matrix } from './capm'
it('cap a4', () => matrix('audionow', 'zL47', { C3: '120p' }, '_C3-120p'), 3600000)
