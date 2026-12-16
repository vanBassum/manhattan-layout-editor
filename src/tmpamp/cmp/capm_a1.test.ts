import { it } from 'vitest'
import { matrix } from './capm'
it('cap a1', () => matrix('audionow', 'zL22', {}, ''), 3600000)
