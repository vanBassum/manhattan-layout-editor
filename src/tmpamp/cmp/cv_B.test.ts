import { it } from 'vitest'
import { evalVals } from './tr'
it('cv B', () => evalVals('B', { R6: '680', C3: '18p', C8: '2.2p' }), 3600000)
