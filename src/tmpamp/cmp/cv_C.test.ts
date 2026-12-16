import { it } from 'vitest'
import { evalVals } from './tr'
it('cv C', () => evalVals('C', { R6: '470', C3: '15p', C8: '2.2p' }), 3600000)
